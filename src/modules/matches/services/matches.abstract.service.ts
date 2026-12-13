import { CreateMatchDto,MakeMoveDto } from '../dto/match.dto';
export type PlayerStatsSummary={played:number;wins:number;draws:number;losses:number;winRate:number};
export type PlayerComparison={stats:PlayerStatsSummary;myStats:PlayerStatsSummary;headToHead:{played:number;viewerWins:number;targetWins:number;draws:number}};
export abstract class MatchesAbstractService{
 abstract quit(userId:string,id:string):Promise<object>;
 abstract create(userId:string,dto?:CreateMatchDto):Promise<object>;
 abstract join(userId:string,code:string):Promise<object>;
 abstract get(userId:string,id:string):Promise<object>;
 abstract list(userId:string):Promise<object>;
 abstract move(userId:string,id:string,dto:MakeMoveDto):Promise<object>;
 abstract draw(userId:string,id:string,action:'offer'|'accept'|'decline'):Promise<object>;
 abstract claimTimeout(userId:string,id:string):Promise<object>;
 abstract comparePlayers(viewerId:string,targetId:string):Promise<PlayerComparison>;
}
