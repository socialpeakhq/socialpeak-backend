import { Test, TestingModule } from '@nestjs/testing';
import { PostAnalyticsController } from './post-analytics.controller';
import { PostAnalyticsService } from './post-analytics.service';

describe('PostAnalyticsController', () => {
  let controller: PostAnalyticsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PostAnalyticsController],
      providers: [{ provide: PostAnalyticsService, useValue: {} }],
    }).compile();

    controller = module.get<PostAnalyticsController>(PostAnalyticsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
