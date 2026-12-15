export type Product = { sku: string; name: string; brand: string; category: string; price: number }
export type EnquiryItem = { sku: string; qty: number }
export type Status = 'New' | 'Quoted' | 'Closed'
export type Enquiry = { id: number; customer: string; phone: string; notes: string; items: EnquiryItem[]; status: Status; reply: string }