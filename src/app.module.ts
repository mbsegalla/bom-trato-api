import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import { ConfigurationModule } from './config/configuration.module.js';
import { DatabaseModule } from './infrastructure/database/database.module.js';
import { HealthModule } from './infrastructure/health/health.module.js';
import { HttpModule } from './infrastructure/http/http.module.js';
import { AddressModule } from './modules/address/address.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { BillingWorkerModule } from './modules/billing/billingWorker.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { LeadsModule } from './modules/leads/leads.module.js';
import { LegalModule } from './modules/legal/legal.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { OnboardingModule } from './modules/onboarding/onboarding.module.js';
import { OrganizationsModule } from './modules/organizations/organizations.module.js';
import { PlansModule } from './modules/plans/plans.module.js';
import { ProductCatalogModule } from './modules/productCatalog/productCatalog.module.js';
import { PublicProfilesModule } from './modules/publicProfiles/publicProfiles.module.js';
import { QuotesModule } from './modules/quotes/quotes.module.js';
import { MercadoPagoConnectionModule } from './modules/receivables/mercadoPagoConnection.module.js';
import { ReceivablesModule } from './modules/receivables/receivables.module.js';
import { ReceivingSettingsModule } from './modules/receivables/receivingSettings.module.js';
import { ReviewsModule } from './modules/reviews/reviews.module.js';
import { ServiceCatalogModule } from './modules/serviceCatalog/serviceCatalog.module.js';
import { WorkOrderPortalModule } from './modules/workOrders/workOrderPortal.module.js';
import { WorkOrdersModule } from './modules/workOrders/workOrders.module.js';

@Module({
  imports: [
    ConfigurationModule,
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    DatabaseModule,
    HttpModule,
    HealthModule,
    NotificationsModule,
    PlansModule,
    AddressModule,
    LegalModule,
    AuthModule,
    OnboardingModule,
    OrganizationsModule,
    PublicProfilesModule,
    ReviewsModule,
    BillingModule,
    BillingWorkerModule,
    CustomersModule,
    LeadsModule,
    ServiceCatalogModule,
    ProductCatalogModule,
    QuotesModule,
    WorkOrdersModule,
    WorkOrderPortalModule,
    ReceivablesModule,
    ReceivingSettingsModule,
    MercadoPagoConnectionModule,
    DashboardModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
