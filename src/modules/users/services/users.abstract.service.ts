import { PlayerComparison } from '../../matches/services/matches.abstract.service';
import { UserDocument } from '../schemas/user.schema';
export type PlayerLookup={user:{id:string;publicId:string;name:string};isSelf:boolean;isFriend:boolean}&PlayerComparison;
export abstract class UsersAbstractService {
  abstract getById(id:string):Promise<UserDocument|null>;
  abstract getByPublicId(publicId:string):Promise<UserDocument|null>;
  abstract publicProfile(user:UserDocument):{id:string;publicId:string;name:string;email?:string};
  abstract lookupWithStats(viewerId:string,publicId:string):Promise<PlayerLookup|null>;
}
