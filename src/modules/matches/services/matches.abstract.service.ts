import { CreateMatchDto,MakeMoveDto } from '../dto/match.dto';
export abstract class MatchesAbstractService{
 abstract quit(userId:string,id:string):Promise<object>;
 abstract create(userId:string,dto?:CreateMatchDto):Promise<object>;
 abstract join(userId:string,code:string):Promise<object>;
 abstract get(userId:string,id:string):Promise<object>;
 abstract list(userId:string):Promise<object>;
 abstract move(userId:string,id:string,dto:MakeMoveDto):Promise<object>;
 abstract draw(userId:string,id:string,action:'offer'|'accept'|'decline'):Promise<object>;
 abstract claimTimeout(userId:string,id:string):Promise<object>;
}
