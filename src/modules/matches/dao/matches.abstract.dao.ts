import { MatchDocument } from '../schemas/match.schema';
export abstract class MatchesAbstractDao{
 abstract finish(id:string,expectedStatus:string,result:string|null,reason:string,extra?:Record<string,unknown>):Promise<MatchDocument|null>;
 abstract create(input:Record<string,unknown>):Promise<MatchDocument>;
 abstract findByCode(code:string):Promise<MatchDocument|null>;
 abstract findById(id:string):Promise<MatchDocument|null>;
 abstract listForUser(userId:string,limit?:number):Promise<MatchDocument[]>;
 abstract listFinishedForUser(userId:string):Promise<MatchDocument[]>;
 abstract join(id:string,userId:string):Promise<MatchDocument|null>;
 abstract setDrawOffer(id:string,userId:string|null):Promise<MatchDocument|null>;
 abstract savePosition(id:string,fen:string,moves:string[],status:string,result:string|null,extra?:Record<string,unknown>):Promise<MatchDocument|null>;
}
