import { QuoteItem } from '../../domain/entities/quoteItem.entity.js';
import { QuoteError } from '../../domain/errors/quote.error.js';
import type { QuoteApplicationService } from '../services/quoteApplicationService.service.js';
import type { AddQuoteItemInput, ChangeQuoteParams } from '../types/quote.types.js';

export class ReplaceQuoteItemUseCase {
  constructor(private readonly processor: QuoteApplicationService) {}

  execute(params: ChangeQuoteParams & { itemId: string }, input: AddQuoteItemInput) {
    return this.processor.mutate(params, async (quote, tx) => {
      const current = quote.snapshot().items.find((item) => item.id === params.itemId);

      if (current === undefined) {
        throw new QuoteError('QUOTE_ITEM_NOT_FOUND');
      }

      const { catalogServiceId, catalogProductId, custom, quantity } = input;

      if ([catalogServiceId, catalogProductId, custom].filter((source) => source !== undefined).length !== 1) {
        throw new QuoteError('INVALID_QUOTE_ITEM');
      }

      const sameService = catalogServiceId !== undefined && catalogServiceId === current.catalogServiceId;
      const sameProduct = catalogProductId !== undefined && catalogProductId === current.catalogProductId;

      const item =
        sameService || sameProduct
          ? QuoteItem.create(
              current.id,
              {
                name: current.name,
                description: current.description,
                unit: current.unit,
                unitAmountInCents: current.unitAmountInCents,
                quantity,
              },
              current.catalogServiceId,
              current.catalogProductId !== null &&
                current.catalogProductId !== undefined &&
                current.unitCostInCents !== null &&
                current.unitCostInCents !== undefined
                ? { id: current.catalogProductId, costAmountInCents: current.unitCostInCents }
                : undefined,
            )
          : await this.processor.item(tx, input, params.itemId);

      quote.replaceItem(params.itemId, item);
    });
  }
}
