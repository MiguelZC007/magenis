import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { passwords } from './modules/auth/adapters/out/passwords.js';
import { connectDatabase, type Database } from './infrastructure/database/client.js';
import { PanelController } from './modules/administrators/adapters/in/http/panel.controller.js';
import { PanelEditorController } from './modules/administrators/adapters/in/http/panel-editor.controller.js';
import { PrismaAdministrators } from './modules/administrators/adapters/out/prisma-administrators.js';
import { PrismaPanel } from './modules/administrators/adapters/out/prisma-panel.js';
import { AdminAccounts } from './modules/administrators/application/ports/admin-accounts.js';
import { PanelReader } from './modules/administrators/application/ports/panel-reader.js';
import { AnalyticsRetention } from './modules/analytics/adapters/in/analytics-retention.js';
import { AnalyticsController } from './modules/analytics/adapters/in/http/analytics.controller.js';
import { PrismaAnalytics } from './modules/analytics/adapters/out/prisma-analytics.js';
import { AnalyticsService } from './modules/analytics/application/analytics-service.js';
import { AccessGuard } from './modules/auth/adapters/in/http/access.guard.js';
import { AuthController } from './modules/auth/adapters/in/http/auth.controller.js';
import { BearerProvider } from './modules/auth/adapters/in/http/bearer-provider.js';
import { PrismaIdentityStore } from './modules/auth/adapters/out/prisma-identity-store.js';
import { TokenService } from './modules/auth/adapters/out/token-service.js';
import { AuthService } from './modules/auth/application/auth-service.js';
import { CatalogController } from './modules/catalog/adapters/in/http/catalog.controller.js';
import { CatalogEditorController } from './modules/catalog/adapters/in/http/catalog-editor.controller.js';
import { DiscountsController } from './modules/catalog/adapters/in/http/discounts.controller.js';
import { MediaController } from './modules/catalog/adapters/in/http/media.controller.js';
import { MinioImages } from './modules/catalog/adapters/out/minio-images.js';
import { PrismaCatalog } from './modules/catalog/adapters/out/prisma-catalog.js';
import { PrismaCatalogEditor } from './modules/catalog/adapters/out/prisma-catalog-editor.js';
import { PrismaDiscounts } from './modules/catalog/adapters/out/prisma-discounts.js';
import { CatalogEditor } from './modules/catalog/application/ports/catalog-editor.js';
import { CatalogReader } from './modules/catalog/application/ports/catalog-reader.js';
import { ProductImages } from './modules/catalog/application/ports/product-images.js';
import { CustomerAccountsController } from './modules/customers/adapters/in/http/customer-accounts.controller.js';
import { PrismaCustomers } from './modules/customers/adapters/out/prisma-customers.js';
import { CustomerAccounts } from './modules/customers/application/ports/customer-accounts.js';
import { PrismaStock } from './modules/inventory/adapters/out/prisma-stock.js';
import { StockAdjustments } from './modules/inventory/application/ports/stock-adjustments.js';
import { PurchasesController } from './modules/purchases/adapters/in/http/purchases.controller.js';
import { PrismaExpenses } from './modules/purchases/adapters/out/prisma-expenses.js';
import { PrismaLots } from './modules/purchases/adapters/out/prisma-lots.js';
import { PrismaProfit } from './modules/purchases/adapters/out/prisma-profit.js';
import { QuotationsController } from './modules/quotations/adapters/in/http/quotations.controller.js';
import { PrismaApproval } from './modules/quotations/adapters/out/prisma-approval.js';
import { PrismaQuotations } from './modules/quotations/adapters/out/prisma-quotations.js';
import { QuotationService } from './modules/quotations/application/quotation-service.js';
import { ApproveQuotation } from './modules/quotations/application/use-cases/approve-quotation.js';
import { ManualSalesController } from './modules/sales/adapters/in/http/manual-sales.controller.js';
import { PrismaManualSales } from './modules/sales/adapters/out/prisma-manual-sales.js';
import { PrismaSales } from './modules/sales/adapters/out/prisma-sales.js';
import { ManualSales } from './modules/sales/application/ports/manual-sales.js';
import { SaleCancellations } from './modules/sales/application/ports/sale-cancellations.js';
export const DATABASE = Symbol('database');
@Module({
  controllers: [
    AnalyticsController,
    PurchasesController,
    CatalogEditorController,
    DiscountsController,
    MediaController,
    PanelEditorController,
    AuthController,
    CatalogController,
    CustomerAccountsController,
    ManualSalesController,
    PanelController,
    QuotationsController,
  ],
  providers: [
    AnalyticsRetention,
    {
      provide: AnalyticsService,
      inject: [DATABASE],
      useFactory: (db: Database) => new AnalyticsService(new PrismaAnalytics(db)),
    },
    { provide: DATABASE, useFactory: connectDatabase },
    {
      provide: PrismaDiscounts,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaDiscounts(db),
    },
    { provide: PrismaLots, inject: [DATABASE], useFactory: (db: Database) => new PrismaLots(db) },
    {
      provide: PrismaExpenses,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaExpenses(db),
    },
    {
      provide: PrismaProfit,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaProfit(db),
    },
    {
      provide: AuthService,
      inject: [DATABASE],
      useFactory: (db: Database) => new AuthService(new PrismaIdentityStore(db), passwords),
    },
    {
      provide: TokenService,
      inject: [DATABASE],
      useFactory: (db: Database) => new TokenService(db, process.env.JWT_SECRET ?? ''),
    },
    {
      provide: CatalogReader,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaCatalog(db),
    },
    { provide: PanelReader, inject: [DATABASE], useFactory: (db: Database) => new PrismaPanel(db) },
    {
      provide: QuotationService,
      inject: [DATABASE],
      useFactory: (db: Database) => new QuotationService(new PrismaQuotations(db)),
    },
    {
      provide: CatalogEditor,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaCatalogEditor(db),
    },
    {
      provide: ProductImages,
      inject: [DATABASE],
      useFactory: (db: Database) => new MinioImages(db),
    },
    {
      provide: StockAdjustments,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaStock(db),
    },
    {
      provide: SaleCancellations,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaSales(db),
    },
    {
      provide: ManualSales,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaManualSales(db),
    },
    {
      provide: CustomerAccounts,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaCustomers(db),
    },
    {
      provide: AdminAccounts,
      inject: [DATABASE],
      useFactory: (db: Database) => new PrismaAdministrators(db),
    },
    {
      provide: BearerProvider,
      inject: [DATABASE],
      useFactory: (db: Database) => new BearerProvider(db, process.env.JWT_SECRET ?? ''),
    },
    {
      provide: ApproveQuotation,
      inject: [DATABASE],
      useFactory: (db: Database) => new ApproveQuotation(new PrismaApproval(db)),
    },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class AppModule {}
