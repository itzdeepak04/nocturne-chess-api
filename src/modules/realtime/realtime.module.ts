import { forwardRef, Module } from '@nestjs/common';import { MatchesModule } from '../matches/matches.module';import { RealtimeGateway } from './realtime.gateway';
@Module({imports:[forwardRef(()=>MatchesModule)],providers:[RealtimeGateway],exports:[RealtimeGateway]})export class RealtimeModule{}
