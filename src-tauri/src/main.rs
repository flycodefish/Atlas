#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod storage;
use std::{fs,io::Write};
use tauri::{Manager,WebviewWindow};
fn msg(e:impl std::fmt::Display)->String { e.to_string() }

#[tauri::command]
fn bridge(window:WebviewWindow,state:tauri::State<storage::Store>,op:String,data:String)->Result<String,String>{
    let dir=window.path().local_data_dir().map_err(msg)?.join("AtlasResearch");
    match op.as_str(){
        "load"|"save"|"restore"|"undo"|"backup-available"=>return storage::run(&dir,&op,&data,&state),
        "export"=>if let Some(file)=rfd::FileDialog::new().set_file_name("Atlas.atlas").add_filter("Atlas",&["atlas"]).save_file(){
            if file.extension().and_then(|v|v.to_str())!=Some("atlas"){return Err("Expected .atlas file".into())}
            let mut tmp=tempfile::NamedTempFile::new_in(file.parent().ok_or("Invalid folder")?).map_err(msg)?;
            tmp.write_all(data.as_bytes()).map_err(msg)?;
            tmp.as_file().sync_all().map_err(msg)?;
            tmp.persist(file).map_err(msg)?;
            return Ok("ok".into())
        },
        "key"|"store"=>{
            let entry=keyring::Entry::new("AtlasResearch","api").map_err(msg)?;
            if op=="store" && !data.is_empty(){entry.set_password(&data).map_err(msg)?}
            else {
                let r=if op=="key"{entry.get_password()}else{entry.delete_credential().map(|_|String::new())};
                match r {Ok(k)=>return Ok(k),Err(keyring::Error::NoEntry)=>{},Err(e)=>return Err(msg(e))}
            }
        },
        "bib"=>if let Some(file)=rfd::FileDialog::new().set_file_name("Atlas.bib").add_filter("BibTeX",&["bib"]).save_file(){
            fs::write(file,data).map_err(msg)?;
        },
        "fullscreen"=>window.set_fullscreen(data=="on").map_err(msg)?,
        "drag"=>window.start_dragging().map_err(msg)?,
        "min"=>window.minimize().map_err(msg)?,
        "max"=>if window.is_maximized().map_err(msg)?{window.unmaximize().map_err(msg)?}else{window.maximize().map_err(msg)?},
        "close"=>window.close().map_err(msg)?,
        _=>return Err("Unknown operation".into())
    }
    Ok(String::new())
}
fn main(){
    tauri::Builder::default().manage(storage::Store::default()).invoke_handler(tauri::generate_handler![bridge])
        .run(tauri::generate_context!()).expect("Atlas startup failed");
}

