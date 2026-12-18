# PartsBook

PartsBook is a mobile-friendly B2B parts catalogue and enquiry system for distributors and approved dealers. It combines a product catalogue, dealer onboarding, pricing, stock information, offline enquiry submission, and real-time enquiry chat in a single web application.

## Features

### Public catalogue

- Browse products by category.
- Search products by name or SKU.
- Filter products by category and brand.
- Sort products by name or price.
- Infinite scrolling for product lists.
- View product images, descriptions, specifications, prices, and stock status.
- Share a product link or copy it when native sharing is unavailable.
- Scan an SKU or barcode using the device camera.
- Directly open a scanned product or search for an unknown code.
- Cache catalogue data and product images for offline use.

### Dealer accounts

- Register a shop with:
  - Shop name
  - Contact person
  - 10-digit phone number
  - 15-character GSTIN
  - Email address
  - Password
- Sign in with role and account-status validation.
- Keep a cached profile for basic offline access.
- Prevent blocked dealers from signing in.
- View and edit contact details.
- Change the account password after verifying the current password.
- View approval status, GSTIN, enquiry totals, and open enquiry totals.
- Restrict dealer and enquiry functions until the shop is approved.

### Approved dealer pricing

- Display approved dealers' discounted wholesale prices.
- Show the original price alongside the dealer price.
- Calculate quantity-based discounts for approved dealers.
- Calculate final unit prices and line totals in the enquiry cart.
- Use the same calculated price information while submitting and reviewing enquiries.

### Enquiry cart

- Add products from catalogue cards or product detail pages.
- Maintain the cart in browser local storage.
- Increase or decrease quantities or enter quantities directly.
- Remove products or clear the cart.
- Add extra notes to an enquiry.
- Submit the dealer name, phone number, products, quantities, and notes.
- Share a sent enquiry summary through WhatsApp.
- View enquiry history, status, items, total, and notes.
- Filter and sort enquiry history.
- Live-update enquiry statuses.

### Offline enquiry support

- Queue enquiries locally with IndexedDB/Dexie when the device is offline.
- Preserve each queued enquiry with a local ID and retry count.
- Automatically synchronize queued enquiries when connectivity returns.
- Show the number of pending and successfully synchronized enquiries.
- Continue showing the cached catalogue while offline.

### Enquiry chat

- Open chat only for enquiries in the `in_progress` or `accepted` state.
- Send and receive live messages through Supabase Realtime.
- Separate dealer and staff messages in the chat interface.
- Show unread chat message counts.
- Mark active chats as read.
- Suppress toast notifications while the relevant chat is visible.
- Disable chat for rejected or closed enquiries.
- Clear chat content permanently when an enquiry is closed.

### Administrator and staff features

- Role-protected staff and admin dashboard.
- View key counts:
  - Active products
  - Low-stock products
  - New enquiries
  - Dealers awaiting approval
- View the five most recent enquiries.
- Filter, search, approve, reject, block, and unblock dealers.
- Review shop, GSTIN, contact, registration, approval, and account status.
- Reset dealer account passwords through the admin account management workflow.
- Prevent staff from approving, rejecting, blocking, or unblocking their own account.

### Product administration

- Add, edit, view, and soft-delete products.
- Search products by name, SKU, or barcode.
- Filter products by active or draft status.
- Scan a barcode while managing products.
- Switch automatically from a new product form to editing mode when an existing SKU/barcode is found.
- Set product name, SKU, barcode, category, brand, unit, price, stock, status, and description.
- Add and edit specifications using key/value fields.
- Upload, preview, reorder, and remove product images.
- Set wholesale discount percentages.
- Adjust inventory by setting, adding, or removing stock.
- Import products in bulk from CSV.
- Download a populated CSV template.
- Validate CSV fields before import.
- Review and edit parsed CSV rows before importing.
- Attach images to CSV-imported products.
- Use low-stock indicators and detailed product information.

### Notifications and PWA

- In-app notifications for:
  - New enquiries
  - Enquiry status changes
  - New chat messages
- Optional browser push-style notifications when granted.
- An unread-message badge in the dealer navigation.
- Installable PWA using a web app manifest.
- Service worker caching for the app shell, catalogue API responses, and product images.
- A prompt for applying available application updates.

## User roles

| Role | Access |
| --- | --- |
| Guest | Public catalogue and product details; list prices only |
| Dealer | Catalogue, profile, approved pricing, enquiry cart/history, and chat |
| Staff | Admin dashboard and enquiry/dealer/product management |
| Admin | Full staff access plus administrative account capabilities |

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Product catalogue and category browsing |
| `/products` | Filtered/searchable product list |
| `/product/:sku` | Product details |
| `/login` | Sign in |
| `/register` | Dealer registration |
| `/enquiry` | Enquiry cart, submission, history, and chat |
| `/profile` | Dealer profile and account settings |
| `/admin` | Staff/admin dashboard |
| `/admin/products` | Product administration |
| `/admin/dealers` | Dealer approval and account management |
| `/admin/enquiries` | Enquiry status and chat management |

## Technology stack

- React 19
- TypeScript
- Vite 8
- React Router 7
- Tailwind CSS 4
- Supabase
  - Authentication
  - PostgreSQL database
  - RPC functions
  - Realtime subscriptions
  - Storage
- Dexie / IndexedDB for the offline enquiry queue
- ZXing for barcode and QR scanning
- Lucide React icons
- Vite PWA plugin and Workbox
- Vercel deployment configuration

## Getting started

### Prerequisites

- Node.js 20 or newer
- npm
- A Supabase project

### Installation

```powershell
npm install
```

### Supabase environment variables

Create or update `.env` in the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_or_publishable_key
```

Both values are required by [src/config/supabase.ts](src/config/supabase.ts). Never place a Supabase service-role key or other secret key in a Vite environment variable.

### Supabase database requirements

The application expects the following Supabase objects and relations:

- `profiles`
- `customers`
- `categories`
- `brands`
- `products`
- `inventory`
- `product_images`
- `product_quantity_discounts`
- `enquiries`
- `enquiry_items`
- `enquiry_responses`
- The `submit_enquiry` RPC function

The project also expects Row Level Security policies to provide access based on the signed-in user's role and account status.

For a new environment, configure authentication email confirmation and redirects to:

```text
<application-origin>/login
```

The product image runtime cache expects public Supabase Storage URLs under:

```text
/storage/v1/object/public/product-images/
```

## Development

Start the local development server:

```powershell
npm run dev
```

Vite will print the local URL, usually `http://localhost:5173`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create a production build |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production build locally |

## Production build

```powershell
npm run build
npm run preview
```

The generated static application is written to `dist/`.

For deployment on Vercel, [vercel.json](vercel.json) rewrites application routes to `index.html` so React Router routes work on direct visits and page refreshes.

## Project structure

```text
src/
  components/       Reusable catalogue, scanner, chat, PWA, and form components
  config/           Supabase client configuration
  data/             Static types and catalogue fallback data
  lib/              Auth, catalogue, database, pricing, sync, and unread helpers
  pages/            Public, dealer, and administrator route screens
  styles/           Shared UI style constants
  App.tsx           Application providers and route definitions
  main.tsx          React entry point and PWA startup
```

## Offline behavior

- Cached catalogue data is stored in local storage.
- The service worker caches the application shell and configured external resources.
- Cart items are retained in browser local storage.
- Offline enquiry submissions are stored in IndexedDB.
- Queued enquiries are synchronized automatically after the browser fires the `online` event.
- Chat, authentication, live status updates, and database writes require connectivity.

## CSV handling

**Package:** Native browser `FileReader` API — no external library.

### Reading CSV data

1. The user picks a `.csv` file via a file input. `FileReader.readAsText()` reads it as a plain string.
2. A custom parser splits the text on line breaks, skips blank lines and any line starting with `#` (used for template example rows), then parses each line character-by-character to handle quoted fields and embedded commas correctly.
3. The first non-skipped line is treated as the header row. Each subsequent line is mapped into a keyed object using those headers.
4. Each row is converted into a typed `CsvRow` object with fields: `sku`, `barcode`, `name`, `description`, `category`, `brand`, `unit`, `price`, `stock`, `status`, and up to 5 spec key/value pairs.
5. Every row is immediately validated (required fields, numeric ranges, SKU format, category existence) and field-level errors are attached to the row object.

### Reviewing and editing before import

6. All parsed rows are displayed in an editable table. Each cell is an input or dropdown — the user can fix errors inline before importing.
7. Category and brand cells use live dropdowns populated from Supabase. New brands typed in the CSV are created automatically on import.
8. Each row also has an **Images** column where the user can attach photos (up to 8 per row, max 5 MB each) before saving.

### Importing to database

9. On "Import", only rows with no validation errors are processed, one at a time.
10. For each row: category is resolved by name, brand is resolved or created, a duplicate check runs against the database (by SKU and by name + specifications), then the product and inventory records are inserted.
11. If images were attached, each file is uploaded to Supabase Storage under `{SKU}/{timestamp}-{index}-{filename}` and a `product_images` row is inserted with the correct `sort_order`.
12. Each row shows live status: Importing → Imported / error with reason.

## Barcode handling

**Package:** `@zxing/library`

### Camera detection

1. When the scanner is opened, `decodeFromConstraints()` is called with `{ video: { facingMode: { ideal: 'environment' } } }`. This asks the browser for the rear camera directly — no device enumeration step before requesting the camera — which triggers the native permission prompt correctly on both iOS Safari and Android Chrome.
2. After the stream is live, `navigator.mediaDevices.enumerateDevices()` is called (at this point permission is already granted, so device labels are populated) only to decide whether to show a **Flip camera** button for devices with multiple cameras.
3. Startup errors from `decodeFromConstraints()` are caught by name: `NotAllowedError` / `PermissionDeniedError` → permission denied message, `NotFoundError` / `DevicesNotFoundError` → no camera message, `NotReadableError` / `TrackStartError` → camera in use by another app, anything else → generic fallback message. A **Try again** button lets the user retry without closing the modal.

### Recognizing a barcode

4. ZXing's `BrowserMultiFormatReader` decodes frames from the video stream continuously. It supports EAN-13, EAN-8, Code 128, QR Code, and other common formats automatically.
5. The decode callback receives a result and an error on every frame. `NotFoundException` is thrown on every frame where no barcode is in view — this is expected and silently ignored. Any other error inside the callback is logged with `console.warn` but not shown to the user; only startup errors (point 3) produce visible error messages.
6. On a successful decode, `result.getText()` returns the barcode string, the reader is reset (stops the camera), and the value is passed to the parent via `onScanned(value)`.
7. In the product catalogue and admin product search, the scanned value is matched against both `sku` and `barcode` fields. If a match is found the product detail is opened directly; if not, the value is placed in the search box so the user can see what was scanned.

## Team

- Raphael Roy
- Mohammed Sahal
- Janvi Prince
