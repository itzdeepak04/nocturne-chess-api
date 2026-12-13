import { Injectable } from '@nestjs/common';import { InjectModel } from '@nestjs/mongoose';import { Model } from 'mongoose';import { MatchesAbstractDao } from './matches.abstract.dao';import { Match,MatchDocument } from '../schemas/match.schema';
@Injectable()export class MatchesDao implements MatchesAbstractDao{
 constructor(@InjectModel(Match.name)private readonly model:Model<MatchDocument>){}
 finish(id:string,expectedStatus:string,result:string|null,reason:string,extra:Record<string,unknown>={}){return this.model.findOneAndUpdate({_id:id,status:expectedStatus},{$set:{status:expectedStatus==='waiting'?'cancelled':'finished',result,endReason:reason,drawOfferBy:null,...extra}},{new:true}).exec();}
 create(input:Record<string,unknown>){return this.model.create(input);}
 findByCode(code:string){return this.model.findOne({code:code.toUpperCase()}).exec();}
 findById(id:string){return this.model.findById(id).exec();}
 listForUser(userId:string,limit=20){return this.model.find({$or:[{white:userId},{black:userId}],status:{$ne:'cancelled'}}).sort({updatedAt:-1,_id:-1}).limit(limit).exec();}
 listFinishedForUser(userId:string){return this.model.find({$or:[{white:userId},{black:userId}],status:'finished'}).select('white black result endReason moves updatedAt').sort({updatedAt:-1,_id:-1}).exec();}
 join(id:string,userId:string){return this.model.findOneAndUpdate({_id:id,black:null,status:'waiting'},{$set:{black:userId,status:'active'}},{new:true}).exec();}
 setDrawOffer(id:string,userId:string|null){return this.model.findOneAndUpdate({_id:id,status:'active'},{$set:{drawOfferBy:userId}},{new:true}).exec();}
 savePosition(id:string,fen:string,moves:string[],status:string,result:string|null,extra:Record<string,unknown>={}){return this.model.findOneAndUpdate({_id:id,status:'active',moves:{$size:moves.length-1}},{$set:{fen,moves,status,result,drawOfferBy:null,...extra}},{new:true}).exec();}
}
