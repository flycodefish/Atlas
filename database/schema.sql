CREATE TABLE IF NOT EXISTS workspace(
 slot INTEGER PRIMARY KEY CHECK(slot=1),
 revision INTEGER NOT NULL, updated TEXT NOT NULL, settings TEXT NOT NULL CHECK(json_valid(settings))
);
CREATE TABLE IF NOT EXISTS papers(
 id TEXT PRIMARY KEY NOT NULL, position INTEGER NOT NULL,
 doi TEXT, title TEXT NOT NULL, data TEXT NOT NULL, updated TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS paper_doi ON papers(doi);
CREATE TABLE IF NOT EXISTS paper_paths(
 paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
 path TEXT NOT NULL, PRIMARY KEY(paper_id,path)
);
CREATE INDEX IF NOT EXISTS by_path ON paper_paths(path);
CREATE TABLE IF NOT EXISTS authorships(
 paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
 ordinal INTEGER NOT NULL, author TEXT NOT NULL, PRIMARY KEY(paper_id,ordinal)
);
CREATE INDEX IF NOT EXISTS by_author ON authorships(author);
CREATE TABLE IF NOT EXISTS rollback_import(slot INTEGER PRIMARY KEY CHECK(slot=1),payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS entity_registry(
 id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, lookup_key TEXT NOT NULL,
 paper_id TEXT UNIQUE REFERENCES papers(id) ON DELETE CASCADE,
 CHECK(kind IN ('paper','direction','person','team','question')),
 CHECK((kind='paper' AND paper_id IS NOT NULL AND id=paper_id) OR (kind<>'paper' AND paper_id IS NULL)),
 UNIQUE(kind,lookup_key)
);
CREATE TABLE IF NOT EXISTS entity_links(
 source TEXT NOT NULL REFERENCES entity_registry(id) ON DELETE CASCADE,
 target TEXT NOT NULL REFERENCES entity_registry(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, CHECK(source<>target),
 PRIMARY KEY(source,target,kind)
);
CREATE INDEX IF NOT EXISTS links_target ON entity_links(target);
CREATE VIEW IF NOT EXISTS current_workspace AS
 SELECT revision,json_set(settings,'$.papers',json((SELECT json_group_array(json(data)) FROM (SELECT data FROM papers ORDER BY position)))) AS payload FROM workspace;
CREATE VIEW IF NOT EXISTS incoming AS SELECT 0 AS expected,'' AS payload,0 AS backup;
DROP TRIGGER IF EXISTS write_snapshot;
CREATE TRIGGER write_snapshot INSTEAD OF INSERT ON incoming BEGIN
 SELECT CASE WHEN NEW.expected<>coalesce((SELECT revision FROM workspace),0)
 THEN RAISE(ABORT,'Workspace changed in another window. Reopen Atlas.') END;
 SELECT CASE WHEN coalesce(json_type(NEW.payload,'$.papers'),'')<>'array' OR
 coalesce(json_type(NEW.payload,'$.path'),'')<>'array' OR
 coalesce(json_type(NEW.payload,'$.topics'),'')<>'array'
 THEN RAISE(ABORT,'Invalid workspace') END;
 INSERT OR REPLACE INTO rollback_import SELECT 1,json_remove(payload,'$.bound','$.enabled') FROM current_workspace WHERE NEW.backup=1;
 INSERT OR REPLACE INTO workspace VALUES(1,NEW.expected+1,datetime('now'),json_remove(NEW.payload,'$.papers'));
 DELETE FROM papers WHERE id NOT IN (SELECT coalesce(json_extract(value,'$._id'),'') FROM json_each(NEW.payload,'$.papers'));
 INSERT INTO papers(id,position,doi,title,data,updated)
 SELECT coalesce(nullif(json_extract(value,'$._id'),''),lower(hex(randomblob(16)))),key,json_extract(value,'$.doi'),json_extract(value,'$.title'),value,datetime('now')
 FROM json_each(NEW.payload,'$.papers') WHERE 1
 ON CONFLICT(id) DO UPDATE SET position=excluded.position,doi=excluded.doi,title=excluded.title,
 data=excluded.data,updated=CASE WHEN papers.data<>excluded.data THEN excluded.updated ELSE papers.updated END
 WHERE papers.data<>excluded.data OR papers.position<>excluded.position;
 UPDATE papers SET data=json_set(data,'$._id',id) WHERE json_extract(data,'$._id') IS NULL;
 SELECT CASE WHEN (SELECT count(*) FROM papers)<>json_array_length(NEW.payload,'$.papers')
 THEN RAISE(ABORT,'Missing or duplicate paper identifier') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM papers WHERE json_extract(data,'$._id') IS NOT id OR length(trim(id))=0
 ) THEN RAISE(ABORT,'Inconsistent paper identifier') END;
 SELECT CASE WHEN EXISTS(
  SELECT normalized FROM (
   SELECT CASE
    WHEN d LIKE 'https://doi.org/%' THEN substr(d,17)
    WHEN d LIKE 'http://doi.org/%' THEN substr(d,16)
    WHEN d LIKE 'https://dx.doi.org/%' THEN substr(d,20)
    WHEN d LIKE 'http://dx.doi.org/%' THEN substr(d,19)
    WHEN d LIKE 'doi:%' THEN trim(substr(d,5))
    ELSE d END AS normalized
   FROM (SELECT lower(trim(doi)) AS d FROM papers WHERE doi IS NOT NULL)
  ) WHERE normalized<>'' GROUP BY normalized HAVING count(*)>1
 ) THEN RAISE(ABORT,'Duplicate DOI') END;
 SELECT CASE WHEN EXISTS(
  SELECT json_extract(data,'$.uid') FROM papers WHERE json_extract(data,'$.uid') IS NOT NULL
  GROUP BY json_extract(data,'$.uid') HAVING count(*)>1
 ) THEN RAISE(ABORT,'Duplicate work key') END;
 DELETE FROM entity_links;
 DELETE FROM entity_registry;
 INSERT INTO entity_registry SELECT id,'paper',id,id FROM papers;
 INSERT INTO entity_registry
 SELECT json_extract(value,'$.id'),json_extract(value,'$.kind'),json_extract(value,'$.key'),NULL
 FROM json_each(NEW.payload,'$.entityIndex');
 INSERT INTO entity_links
 SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]')
 FROM json_each(NEW.payload,'$.entityEdges');
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM entity_links l
  JOIN entity_registry a ON a.id=l.source JOIN entity_registry b ON b.id=l.target
  WHERE NOT (
   (l.kind='child' AND a.kind='direction' AND b.kind='direction') OR
   (l.kind='filed' AND a.kind='paper' AND b.kind='direction') OR
   (l.kind='authored' AND a.kind='person' AND b.kind='paper') OR
   (l.kind IN ('member','role') AND a.kind='team' AND b.kind='person') OR
   (l.kind='asks' AND a.kind='direction' AND b.kind='question') OR
   (l.kind='evidence' AND a.kind='question' AND b.kind='paper') OR
   (l.kind IN ('cites','versionOf','继承','改进','交叉','竞争') AND a.kind='paper' AND b.kind='paper')
  )
 ) THEN RAISE(ABORT,'Invalid entity relationship') END;
END;
CREATE TRIGGER IF NOT EXISTS link_new AFTER INSERT ON papers BEGIN
 INSERT OR IGNORE INTO paper_paths SELECT NEW.id,value FROM json_each(NEW.data,'$.paths');
 INSERT INTO authorships SELECT NEW.id,key,value FROM json_each(NEW.data,'$.authors');
END;
CREATE TRIGGER IF NOT EXISTS update_links AFTER UPDATE OF data ON papers WHEN NEW.data<>OLD.data BEGIN
 DELETE FROM paper_paths WHERE paper_id=OLD.id;
 DELETE FROM authorships WHERE paper_id=OLD.id;
 INSERT OR IGNORE INTO paper_paths SELECT NEW.id,value FROM json_each(NEW.data,'$.paths');
 INSERT INTO authorships SELECT NEW.id,key,value FROM json_each(NEW.data,'$.authors');
END;
PRAGMA user_version=3;


