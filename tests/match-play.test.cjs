const {test}=require('node:test');
const assert=require('node:assert/strict');
require('reflect-metadata');
const {Chess}=require('chess.js');
const {MatchesService}=require('../dist/modules/matches/services/matches.service');
function setup() {
 const match={_id:'match',white:'white',black:'black',code:'ABC123',fen:new Chess().fen(),moves:[],status:'active'};
 const dao={finish:async(id,status,result,endReason)=>match.status===status?Object.assign(match,{status:status==='waiting'?'cancelled':'finished',result,endReason}):null,findById:async()=>match,findByCode:async()=>null,create:async input=>({...input,_id:'new'}),savePosition:async(id,fen,moves,status,result)=>Object.assign(match,{fen,moves,status,result})};
 return {service:new MatchesService(dao),match};
}
test('only the player whose turn it is can move',async()=>{
 const {service,match}=setup();
 await assert.rejects(service.move('black','match',{from:'e2',to:'e4'}));
 await assert.rejects(service.move('outsider','match',{from:'e2',to:'e4'}));
 const updated=await service.move('white','match',{from:'e2',to:'e4'});
 assert.deepEqual(updated.moves,['e4']);
 assert.equal(new Chess(match.fen).turn(),'b');
});
test('repetition survives persisted moves across requests',async()=>{
 const {service}=setup();let result;
 for(let round=0;round<2;round++) {
  for(const [user,from,to] of [['white','g1','f3'],['black','g8','f6'],['white','f3','g1'],['black','f6','g8']])result=await service.move(user,'match',{from,to});
 }
 assert.equal(result.status,'finished');assert.equal(result.result,'1/2-1/2');
});
test('generated codes are accepted by the join format',async()=>{
 const {service}=setup();
 for(let i=0;i<20;i++)assert.match((await service.create('white')).code,/^[A-Z0-9]{6}$/);
});
test('quitting awards the opponent a final win and blocks later moves',async()=>{
 for(const [player,result] of [['white','0-1'],['black','1-0']]){
  const {service,match}=setup();
  await assert.rejects(service.quit('outsider','match'));
  assert.equal(match.status,'active');
  const ended=await service.quit(player,'match');
  assert.equal(ended.status,'finished');assert.equal(ended.result,result);assert.equal(ended.endReason,'resignation');
  await assert.rejects(service.move('white','match',{from:'e2',to:'e4'}));
  const repeated=await service.quit(player==='white'?'black':'white','match');
  assert.equal(repeated.result,result);
 }
});
test('quitting a waiting room cancels without awarding a win',async()=>{
 const {service,match}=setup();match.status='waiting';match.black=null;
 const result=await service.quit('white','match');
 assert.equal(result.status,'cancelled');assert.equal(result.result,null);
});
test('a completed result is not overwritten by quitting',async()=>{
 const {service,match}=setup();match.status='finished';match.result='1/2-1/2';
 assert.equal((await service.quit('white','match')).result,'1/2-1/2');
});
test('a waiting-room join race is resolved as resignation after re-reading',async()=>{
 const match={_id:'match',white:'white',black:null,fen:new Chess().fen(),moves:[],status:'waiting'};
 let attempts=0;
 const dao={findById:async()=>match,finish:async(id,status,result,endReason)=>{
  if(attempts++===0){match.status='active';match.black='black';return null;}
  return Object.assign(match,{status:'finished',result,endReason});
 }};
 const service=new MatchesService(dao);
 assert.equal((await service.quit('white','match')).result,'0-1');
});
test('controller join and quit emit realtime match updates',async()=>{
 const {MatchesController}=require('../dist/modules/matches/controllers/matches.controller');
 const emitted=[];
 const service={
  join:async()=>({id:'m1',status:'active'}),
  quit:async()=>({id:'m1',status:'finished',result:'0-1'}),
 };
 const controller=new MatchesController(service,{emitMatchUpdated:m=>emitted.push(m)});
 await controller.join({userId:'u2'},{code:'ABC123'});
 await controller.quit({userId:'u1'},'m1');
 assert.deepEqual(emitted,[{id:'m1',status:'active'},{id:'m1',status:'finished',result:'0-1'}]);
});
test('realtime gateway returns move error instead of throwing on invalid move',async()=>{
 const {RealtimeGateway}=require('../dist/modules/realtime/realtime.gateway');
 const gw=new RealtimeGateway({},{move:async()=>{throw new Error('It is not your turn');}});
 const res=await gw.move({data:{user:{userId:'u1'}}},{matchId:'m1',from:'e2',to:'e4'});
 assert.deepEqual(res,{error:'It is not your turn'});
});
test('friends service auto-accepts mutual pending requests, supports decline and remove',async()=>{
 const {FriendsService}=require('../dist/modules/friends/services/friends.service');
 const users={
  u1:{_id:'507f1f77bcf86cd799439011',publicId:'NC-111111',friends:[]},
  u2:{_id:'507f1f77bcf86cd799439022',publicId:'NC-222222',friends:[]},
 };
 const reqs=[{_id:'r1',sender:users.u2._id,recipient:users.u1._id,status:'pending'}];
 const dao={
  create:async(sender,recipient)=>({sender,recipient,status:'pending'}),
  pendingBetween:async(a,b)=>reqs.find(r=>r.status==='pending'&&((r.sender===a&&r.recipient===b)||(r.sender===b&&r.recipient===a)))||null,
  findOwnedPending:async(id,recipient)=>reqs.find(r=>r._id===id&&r.recipient===recipient&&r.status==='pending')||null,
  setStatus:async(id,status)=>{const r=reqs.find(x=>x._id===id);if(r)r.status=status;},
 };
 const usersDao={
  findByPublicId:async p=>Object.values(users).find(u=>u.publicId===p)||null,
  findById:async id=>Object.values(users).find(u=>u._id===id)||null,
  addFriend:async(id,fid)=>{const u=Object.values(users).find(x=>x._id===id);if(u&&!u.friends.includes(fid))u.friends.push(fid);},
  removeFriend:async(id,fid)=>{const u=Object.values(users).find(x=>x._id===id);if(u)u.friends=u.friends.filter(x=>x!==fid);},
 };
 const svc=new FriendsService(dao,usersDao);
 const auto=await svc.send(users.u1._id,'NC-222222');
 assert.equal(auto.status,'accepted');
 assert.deepEqual(users.u1.friends,[users.u2._id]);
 assert.deepEqual(users.u2.friends,[users.u1._id]);
 await svc.remove(users.u1._id,users.u2._id);
 assert.deepEqual(users.u1.friends,[]);
 assert.deepEqual(users.u2.friends,[]);
 reqs.push({_id:'r2',sender:users.u2._id,recipient:users.u1._id,status:'pending'});
 const dec=await svc.decline(users.u1._id,'r2');
 assert.equal(dec.status,'declined');
 assert.equal(reqs[1].status,'declined');
});
test('draw offers can be offered, declined, and accepted for 1/2-1/2',async()=>{
 const match={_id:'m1',white:'white',black:'black',code:'ABC123',fen:new Chess().fen(),moves:[],status:'active',drawOfferBy:null,result:null,endReason:null};
 const dao={
  findById:async()=>match,
  setDrawOffer:async(id,userId)=>Object.assign(match,{drawOfferBy:userId}),
  finish:async(id,expected,result,endReason)=>Object.assign(match,{status:'finished',result,endReason,drawOfferBy:null}),
 };
 const service=new MatchesService(dao);
 await service.draw('white','m1','offer');
 assert.equal(match.drawOfferBy,'white');
 await assert.rejects(service.draw('white','m1','accept'));
 await service.draw('black','m1','decline');
 assert.equal(match.drawOfferBy,null);
 await service.draw('black','m1','offer');
 const ended=await service.draw('white','m1','accept');
 assert.equal(ended.status,'finished');
 assert.equal(ended.result,'1/2-1/2');
 assert.equal(ended.endReason,'agreement');
});
test('timed match deducts clock, adds increment, and handles timeout',async()=>{
 const match={_id:'m1',white:'white',black:'black',code:'ABC123',fen:new Chess().fen(),moves:[],status:'active',timeControl:{initialMs:180000,incrementMs:2000},whiteTimeMs:180000,blackTimeMs:180000,turnStartedAt:null,drawOfferBy:null,result:null,endReason:null};
 const dao={
  findById:async()=>match,
  savePosition:async(id,fen,moves,status,result,extra={})=>Object.assign(match,{fen,moves,status,result,...extra}),
  finish:async(id,expected,result,endReason,extra={})=>Object.assign(match,{status:'finished',result,endReason,...extra}),
  listForUser:async()=>[match],
 };
 const service=new MatchesService(dao);
 await service.move('white','m1',{from:'e2',to:'e4'});
 assert.equal(match.whiteTimeMs,180000);
 assert.ok(match.turnStartedAt instanceof Date);
 match.turnStartedAt=new Date(Date.now()-5000);
 await service.move('black','m1',{from:'e7',to:'e5'});
 assert.ok(match.blackTimeMs<=177000&&match.blackTimeMs>=176000);
 match.turnStartedAt=new Date(Date.now()-200000);
 const flagged=await service.claimTimeout('black','m1');
 assert.equal(flagged.status,'finished');
 assert.equal(flagged.result,'0-1');
 assert.equal(flagged.endReason,'timeout');
 const summary=await service.list('black');
 assert.equal(summary.stats.wins,1);
 assert.equal(summary.recent.length,1);
});

test('player lookup returns online stats and head-to-head comparison without sending request',async()=>{
 const {UsersService}=require('../dist/modules/users/services/users.service');
 const viewerFinished=[
  {white:'me',black:'other',status:'finished',result:'1-0'},
  {white:'other',black:'me',status:'finished',result:'1-0'},
  {white:'me',black:'third',status:'finished',result:'1/2-1/2'},
 ];
 const targetFinished=[
  {white:'me',black:'other',status:'finished',result:'1-0'},
  {white:'other',black:'me',status:'finished',result:'1-0'},
  {white:'other',black:'third',status:'finished',result:'1-0'},
 ];
 const matches=new MatchesService({
  listFinishedForUser:async(uid)=>uid==='me'?viewerFinished:targetFinished,
 });
 const users=new UsersService({
  findByPublicId:async(code)=>code==='NC-112233'?{_id:'other',name:'Aarav',publicId:'NC-112233',friends:[]}:null,
 },matches);
 const lookup=await users.lookupWithStats('me','nc-112233');
 assert.equal(lookup.user.name,'Aarav');
 assert.equal(lookup.isSelf,false);
 assert.equal(lookup.isFriend,false);
 assert.deepEqual(lookup.stats,{played:3,wins:2,draws:0,losses:1,winRate:67});
 assert.deepEqual(lookup.myStats,{played:3,wins:1,draws:1,losses:1,winRate:33});
 assert.deepEqual(lookup.headToHead,{played:2,viewerWins:1,targetWins:1,draws:0});
});
