
import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ProductsModule } from './products/products.module.js';
import { AiModule } from './ai/ai.module.js'; 

@Module({
  imports: [
    PrismaModule,
    CategoriesModule,
    ProductsModule,
    AiModule, 
  ],
})
export class AppModule {}