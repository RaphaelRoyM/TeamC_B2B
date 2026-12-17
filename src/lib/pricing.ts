export type QuantityDiscount = {
  id?: string
  product_id?: string
  min_quantity: number
  discount_percentage: number
}
 
export type ProductPricing = {
  actualPrice: number
  wholesaleDiscount: number
  wholesalePrice: number
  quantityDiscount: number
  finalUnitPrice: number
  lineTotal: number
}
 
export function getQuantityDiscount(
  quantity: number,
  rules: QuantityDiscount[]
): number {
  if (quantity <= 0) return 0
 
  const applicableRules = rules
    .filter(
      (rule) =>
        quantity >= rule.min_quantity &&
        rule.min_quantity > 0
    )
    .sort(
      (a, b) => b.min_quantity - a.min_quantity
    )
 
  return Number(
    applicableRules[0]?.discount_percentage ?? 0
  )
}
 
export function calculateProductPricing(
  actualPrice: number,
  wholesaleDiscount: number,
  quantity: number,
  rules: QuantityDiscount[],
  isApprovedDealer: boolean
): ProductPricing {
  const wholesalePrice = isApprovedDealer
    ? actualPrice * (1 - wholesaleDiscount / 100)
    : actualPrice
 
  const quantityDiscount = isApprovedDealer
    ? getQuantityDiscount(quantity, rules)
    : 0
 
  const finalUnitPrice =
    wholesalePrice * (1 - quantityDiscount / 100)
 
  return {
    actualPrice,
    wholesaleDiscount: isApprovedDealer ? wholesaleDiscount : 0,
    wholesalePrice: Number(wholesalePrice.toFixed(2)),
    quantityDiscount,
    finalUnitPrice: Number(finalUnitPrice.toFixed(2)),
    lineTotal: Number(
      (finalUnitPrice * quantity).toFixed(2)
    ),
  }
}