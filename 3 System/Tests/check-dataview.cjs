// Evaluate the real installed Dataview parser and query engine; host UI imports are inert stubs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'../..');
function checkHomeResearchQuery(){
const stub=new Proxy(function(){},{get:(target,key)=>key==='prototype'?Object.prototype:stub,apply:()=>stub,construct:()=>({})});
const context={module:{exports:{}},exports:{},require:name=>{if(['obsidian','@codemirror/state','@codemirror/view','@codemirror/language'].includes(name))return stub;throw Error('Unexpected import: '+name)},console,Buffer,setTimeout,clearTimeout,setInterval,clearInterval,TextEncoder,TextDecoder,URL};
context.global=context;context.globalThis=context;
let source=fs.readFileSync(root+'/.obsidian/plugins/dataview/main.js','utf8');
source+='\nmodule.exports.__dqlCheck={parseQuery,Context,Link,executeCoreExtract,DEFAULT_SETTINGS};';
vm.runInNewContext(source,context,{filename:'installed-dataview.js'});
const d=context.module.exports.__dqlCheck;
const home=fs.readFileSync(root+'/0 Home.md','utf8');
function homeQuery(heading,folder){
 const section=home.split(/^## /m).find(part=>part.startsWith(heading+'\n'));
 const query=section?.match(/^```dataview\n([\s\S]*?)^```$/m)?.[1];
 assert(query,'Missing Dataview query in '+heading);
 assert(query.includes('FROM "'+folder+'"'));
 const parsed=d.parseQuery(query);assert(parsed.successful,parsed.error);
 return parsed.value;
}
const parsed=homeQuery('Continue research','1 Work');
const data=[{id:'project-log',data:{type:'research-log',file:{folder:'1 Work/Project A/Research Log',link:d.Link.file('1 Work/Project A/Research Log/Entry.md'),mtime:2}}},{id:'paper-log',data:{type:'research-log',file:{folder:'1 Work/Project A/Papers/Paper One/Research Log',link:d.Link.file('1 Work/Project A/Papers/Paper One/Research Log/Entry.md'),mtime:3}}}];
const ctx=new d.Context({normalize:p=>p,resolve:()=>null,exists:()=>true},d.DEFAULT_SETTINGS);
const fields=Object.fromEntries(parsed.header.fields.map(f=>[f.name,f.field]));
const result=d.executeCoreExtract(data,ctx,parsed.operations,fields);assert(result.successful,result.error);
const rows=result.value.data;assert.equal(rows.length,2);
assert.equal(rows[0].data.Project.display,'Project A');assert.equal(rows[0].data.Paper.display,'Paper One');
assert.equal(rows[0].data.Project.path,'1 Work/Project A/Home.md');assert.equal(rows[0].data.Paper.path,'1 Work/Project A/Papers/Paper One/Home.md');
assert.equal(rows[1].data.Project.display,'Project A');assert.equal(rows[1].data.Paper,'');
const events=homeQuery('Paper reading','4 Library/Sessions');
const resourcePath='4 Library/Items/Paper.md';
const readingCtx=new d.Context({normalize:p=>p,resolve:p=>p===resourcePath?{total_pages:20}:null,exists:()=>true},d.DEFAULT_SETTINGS);
const readingFields=Object.fromEntries(events.header.fields.map(f=>[f.name,f.field]));
const sessions=[
 {id:'latest',data:{type:'reading-event',current_page:5,resource:d.Link.file(resourcePath),file:{ctime:2}}},
 {id:'older',data:{type:'reading-event',current_page:2,resource:d.Link.file('4 Library/Items/Missing.md'),file:{ctime:1}}},
 {id:'unrelated',data:{type:'research-log',current_page:2,file:{ctime:3}}}
];
const readingResult=d.executeCoreExtract(sessions,readingCtx,events.operations,readingFields);assert(readingResult.successful,readingResult.error);
const readingRows=readingResult.value.data;
assert.equal(readingRows.length,2);
assert.equal(readingRows[0].data.Progress,'25%');
assert.equal(readingRows[1].data.Progress,'—');
}
module.exports=checkHomeResearchQuery;
if(require.main===module){checkHomeResearchQuery();console.log('Installed Dataview engine: Home research and reading queries verified.');}
