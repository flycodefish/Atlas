use rusqlite::{Connection,params};
use std::{fs,path::Path,sync::Mutex};
use super::msg;

#[derive(Default)]
pub struct Store(pub Mutex<Option<i64>>);

pub fn run(dir:&Path,op:&str,data:&str,state:&Store)->Result<String,String>{
    let mut known=state.0.lock().map_err(msg)?;
    fs::create_dir_all(dir).map_err(msg)?;
    let mut db=Connection::open(dir.join("atlas.db")).map_err(msg)?;
    db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;").map_err(msg)?;
    let tx=db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(msg)?;
    let version:i64=tx.query_row("PRAGMA user_version",[],|r|r.get(0)).map_err(msg)?;
    match version {
        0|1|2=>tx.execute_batch(include_str!("../../database/schema.sql")).map_err(msg)?,
        3=>{},
        _=>return Err("Unsupported Atlas database version".into()),
    }
    let mut revision:i64=tx.query_row("SELECT coalesce((SELECT revision FROM workspace),0)",[],|r|r.get(0)).map_err(msg)?;
    let mut result=String::new();
    if op=="load" {
        let legacy=dir.join("workspace.json");
        if revision==0 && legacy.try_exists().map_err(msg)? {
            let raw=fs::read_to_string(legacy).map_err(msg)?;
            tx.execute("INSERT INTO incoming VALUES(0,?1,0)",[raw.trim_start_matches('\u{feff}')]).map_err(msg)?;
            revision=1;
        }
        if revision>0 {
            result=tx.query_row("SELECT payload FROM current_workspace",[],|r|r.get(0)).map_err(msg)?;
        }
    }else if op=="backup-available"{
        return tx.query_row("SELECT CAST(count(*) AS TEXT) FROM rollback_import",[],|r|r.get(0)).map_err(msg);
    }else{
        if *known!=Some(revision){return Err("Workspace changed. Reopen Atlas.".into())}
        let payload=if op=="undo" {
            tx.query_row("SELECT payload FROM rollback_import",[],|r|r.get::<_,String>(0)).map_err(msg)?
        }else{data.to_owned()};
        tx.execute("INSERT INTO incoming VALUES(?1,?2,?3)",params![revision,payload,op!="save"]).map_err(msg)?;
        revision+=1;
    }
    tx.commit().map_err(msg)?;
    *known=Some(revision);
    Ok(result)
}
