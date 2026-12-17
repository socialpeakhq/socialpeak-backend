import { Test, TestingModule } from '@nestjs/testing';
import { PostAnalyticsService } from './post-analytics.service';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { MetaService } from '../meta/meta.service';

describe('PostAnalyticsService', () => {
  let service: PostAnalyticsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostAnalyticsService,
        { provide: PrismaService, useValue: {} },
        { provide: ConfigService, useValue: {} },
        { provide: MetaService, useValue: {} },
      ],
    }).compile();

    service = module.get<PostAnalyticsService>(PostAnalyticsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
