import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../infrastructure/database/database.module.js';

import { CatalogProductUnitOfWork } from './application/ports/catalogProductUnitOfWork.port.js';
import { ProductInventory } from './application/ports/productInventory.port.js';
import { ProductCatalogApplicationService } from './application/services/productCatalogApplicationService.service.js';
import { ArchiveCatalogProductUseCase } from './application/useCases/archiveCatalogProduct.useCase.js';
import { CreateCatalogProductUseCase } from './application/useCases/createCatalogProduct.useCase.js';
import { GetCatalogProductUseCase } from './application/useCases/getCatalogProduct.useCase.js';
import { ListCatalogProductsUseCase } from './application/useCases/listCatalogProducts.useCase.js';
import { RestoreCatalogProductUseCase } from './application/useCases/restoreCatalogProduct.useCase.js';
import { UpdateCatalogProductUseCase } from './application/useCases/updateCatalogProduct.useCase.js';
import { PrismaCatalogProductUnitOfWork } from './infrastructure/transactions/prismaCatalogProductUnitOfWork.js';
import { InventoryOverview } from './application/ports/inventoryOverview.port.js';
import { PrismaInventoryOverview } from './infrastructure/transactions/prismaInventoryOverview.js';
import { PrismaProductInventory } from './infrastructure/transactions/prismaProductInventory.js';
import { CatalogProductsController } from './presentation/http/controllers/catalogProducts.controller.js';
import { InventoryOverviewController } from './presentation/http/controllers/inventoryOverview.controller.js';
import { ProductInventoryController } from './presentation/http/controllers/productInventory.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [CatalogProductsController, ProductInventoryController, InventoryOverviewController],
  providers: [
    { provide: InventoryOverview, useClass: PrismaInventoryOverview },
    { provide: ProductInventory, useClass: PrismaProductInventory },
    {
      provide: CatalogProductUnitOfWork,
      useClass: PrismaCatalogProductUnitOfWork,
    },
    {
      provide: ProductCatalogApplicationService,
      useFactory: (unitOfWork: CatalogProductUnitOfWork) => new ProductCatalogApplicationService(unitOfWork),
      inject: [CatalogProductUnitOfWork],
    },
    {
      provide: CreateCatalogProductUseCase,
      useFactory: (processor: ProductCatalogApplicationService) => new CreateCatalogProductUseCase(processor),
      inject: [ProductCatalogApplicationService],
    },
    {
      provide: ListCatalogProductsUseCase,
      useFactory: (processor: ProductCatalogApplicationService) => new ListCatalogProductsUseCase(processor),
      inject: [ProductCatalogApplicationService],
    },
    {
      provide: GetCatalogProductUseCase,
      useFactory: (processor: ProductCatalogApplicationService) => new GetCatalogProductUseCase(processor),
      inject: [ProductCatalogApplicationService],
    },
    {
      provide: UpdateCatalogProductUseCase,
      useFactory: (processor: ProductCatalogApplicationService) => new UpdateCatalogProductUseCase(processor),
      inject: [ProductCatalogApplicationService],
    },
    {
      provide: ArchiveCatalogProductUseCase,
      useFactory: (processor: ProductCatalogApplicationService) => new ArchiveCatalogProductUseCase(processor),
      inject: [ProductCatalogApplicationService],
    },
    {
      provide: RestoreCatalogProductUseCase,
      useFactory: (processor: ProductCatalogApplicationService) => new RestoreCatalogProductUseCase(processor),
      inject: [ProductCatalogApplicationService],
    },
  ],
})
export class ProductCatalogModule {}
