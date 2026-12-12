import { Type } from 'class-transformer';import { IsIn,IsInt,IsOptional,IsString,Matches,Max,Min,ValidateNested } from 'class-validator';
export class TimeControlDto{@IsInt()@Min(60000)@Max(3600000)initialMs!:number;@IsInt()@Min(0)@Max(60000)incrementMs!:number;}
export class CreateMatchDto{@IsOptional()@ValidateNested()@Type(()=>TimeControlDto)timeControl?:TimeControlDto|null;}
export class JoinMatchDto{@IsString()@Matches(/^[A-Z0-9]{6}$/)code!:string;}
export class MakeMoveDto{@Matches(/^[a-h][1-8]$/)from!:string;@Matches(/^[a-h][1-8]$/)to!:string;@IsOptional()@IsIn(['q','r','b','n'])promotion?:string;}
export class DrawActionDto{@IsIn(['offer','accept','decline'])action!:'offer'|'accept'|'decline';}
