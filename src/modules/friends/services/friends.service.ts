import { BadRequestException,ConflictException,Injectable,NotFoundException } from '@nestjs/common';import { MESSAGE } from '../../../common/messages/messages.constant';import { UsersAbstractDao } from '../../users/dao/users.abstract.dao';import { FriendsAbstractDao } from '../dao/friends.abstract.dao';import { FriendsAbstractService } from './friends.abstract.service';
@Injectable()export class FriendsService implements FriendsAbstractService{
 constructor(private readonly dao:FriendsAbstractDao,private readonly users:UsersAbstractDao){}
 async send(userId:string,publicId:string){
  const target=await this.users.findByPublicId(publicId);
  if(!target)throw new NotFoundException(MESSAGE.FRIEND.USER_NOT_FOUND);
  const targetId=String(target._id);
  if(targetId===userId)throw new BadRequestException(MESSAGE.FRIEND.INVALID_REQUEST);
  const current=await this.users.findById(userId);
  if(current?.friends.some(id=>String(id)===targetId))throw new ConflictException(MESSAGE.FRIEND.ALREADY_FRIENDS);
  const existing=await this.dao.pendingBetween(userId,targetId);
  if(existing){
   if(String(existing.sender)===targetId)return this.accept(userId,String(existing._id));
   throw new ConflictException(MESSAGE.FRIEND.INVALID_REQUEST);
  }
  return this.dao.create(userId,targetId);
 }
 async accept(userId:string,requestId:string){
  const request=await this.dao.findOwnedPending(requestId,userId);
  if(!request)throw new NotFoundException(MESSAGE.FRIEND.INVALID_REQUEST);
  await Promise.all([this.users.addFriend(userId,String(request.sender)),this.users.addFriend(String(request.sender),userId),this.dao.setStatus(requestId,'accepted')]);
  return {requestId,status:'accepted'};
 }
 async decline(userId:string,requestId:string){
  const request=await this.dao.findOwnedPending(requestId,userId);
  if(!request)throw new NotFoundException(MESSAGE.FRIEND.INVALID_REQUEST);
  await this.dao.setStatus(requestId,'declined');
  return {requestId,status:'declined'};
 }
 async remove(userId:string,friendId:string){
  if(!/^[a-f0-9]{24}$/i.test(friendId))throw new NotFoundException(MESSAGE.FRIEND.USER_NOT_FOUND);
  await Promise.all([this.users.removeFriend(userId,friendId),this.users.removeFriend(friendId,userId)]);
  return {friendId,removed:true};
 }
 async pending(userId:string){return this.dao.findPendingForUser(userId);}
 async list(userId:string){const users=await this.users.listFriends(userId);return users.map(user=>({id:String(user._id),name:user.name,publicId:user.publicId}));}
}
