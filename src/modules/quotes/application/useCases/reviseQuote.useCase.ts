import type { QuoteApplicationService } from '../services/quoteApplicationService.service.js';
import type { ChangeQuoteParams, QuoteDetailsResult } from '../types/quote.types.js';

export class ReviseQuoteUseCase {
  constructor(private readonly processor: QuoteApplicationService) {}

  execute(params: ChangeQuoteParams): Promise<QuoteDetailsResult> {
    return this.processor.run(params, async (tx) => {
      const quote = await this.processor.load(tx, params.quoteId);

      quote.assertVersion(params.version);

      const changeRequest = await tx.shares.findLatestChangeRequest(params.quoteId);
      const previousProposal = quote.revise(changeRequest);
      const now = new Date();

      await this.processor.customer(tx, quote.snapshot().customerId);
      quote.recordChange(params.userId, now);

      await tx.quotes.save(quote, params.version, previousProposal);
      await tx.shares.revokeForQuote(params.quoteId, now);

      return { ...quote.snapshot(), changeRequest };
    });
  }
}
