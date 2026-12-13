import { Injectable } from '@nestjs/common';
import { MatchesAbstractService } from '../../matches/services/matches.abstract.service';
import { UsersAbstractDao } from '../dao/users.abstract.dao';
import { UserDocument } from '../schemas/user.schema';
import { PlayerLookup, UsersAbstractService } from './users.abstract.service';
@Injectable()
export class UsersService implements UsersAbstractService {
  constructor(private readonly usersDao:UsersAbstractDao,private readonly matches:MatchesAbstractService){}
  getById(id:string){return this.usersDao.findById(id);}
  getByPublicId(publicId:string){return this.usersDao.findByPublicId(publicId);}
  publicProfile(user:UserDocument){return {id:user._id.toString(),publicId:user.publicId,name:user.name,email:user.email};}
  async lookupWithStats(viewerId:string,publicId:string):Promise<PlayerLookup|null>{
    const target=await this.usersDao.findByPublicId(publicId.trim().toUpperCase());
    if(!target)return null;
    const targetId=String(target._id);
    const comparison=await this.matches.comparePlayers(viewerId,targetId);
    const isFriend=Array.isArray(target.friends)&&target.friends.some((id:unknown)=>String(id)===viewerId);
    return {user:{id:targetId,publicId:target.publicId,name:target.name},isSelf:targetId===viewerId,isFriend,...comparison};
  }
}
