বাজার ঘর (Bazar Ghor)
==========================

বাংলাদেশের অনলাইন মার্কেটপ্লেস — Customer Storefront, Admin Panel এবং Supplier Portal।

প্রকল্পের নাম/ব্র্যান্ড:
- বাংলা: বাজার ঘর
- English: Bazar Ghor
- বর্তমান ব্যক্তিগত logo এবং PWA icon files assets/brand/ ফোল্ডারে রাখা আছে।
- বিদ্যমান logo/image assets পরিবর্তন না করে ব্যবহার করতে হবে।

প্রযুক্তি:
- Node.js 26
- Express 5
- Neon PostgreSQL (@neondatabase/serverless)
- Plain HTML/CSS/JavaScript storefront ও management pages
- PWA service worker এবং install prompt

প্রধান ফোল্ডার:
- index.html                  Customer storefront
- backend/server.js           Express API ও migration startup
- backend/customer-auth.js    Customer auth module
- backend/supplier-auth.js    Supplier auth module
- backend/supplier-products.js Supplier catalog/order endpoints
- database/                   Existing schema ও additive migrations
- pages/                      Customer, Admin ও Supplier pages
- assets/                     Frontend scripts, CSS ও brand assets
- scripts/                    Validation ও utility scripts
- manifest.webmanifest        PWA app metadata
- service-worker.js            PWA cache/offline behavior

লোকাল ডেভেলপমেন্ট:
1. Node.js 26 ইনস্টল রাখুন।
2. Project root-এ terminal খুলুন।
3. npm ci চালান (প্রথমবার lockfile না থাকলে npm install)।
4. .env.example কপি করে .env নাম দিন।
5. ব্যক্তিগত .env-এ নিজের Neon DATABASE_URL এবং প্রয়োজনীয় secret values বসান।
6. npm run check চালিয়ে static validation করুন।
7. npm run dev চালান।
8. Browser-এ http://localhost:5000 খুলুন।
9. Database health check: http://localhost:5000/api/health/db

Environment variables:
- DATABASE_URL: Neon PostgreSQL connection string (required).
- JWT_SECRET: at least 32 characters, unique random secret (required).
- PORT: local server port; default 5000.
- ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD: only for the optional create-admin script.
- UPLOAD_DIR: optional uploads directory.
- WHATSAPP_NUMBER / FACEBOOK_URL / DEFAULT_DELIVERY_CHARGE: optional storefront settings.
- BKASH_RECEIVE_NUMBER / NAGAD_RECEIVE_NUMBER: existing payment environment values.
- VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT: optional web push settings.

Customer Account ও Login Session:
- Customer account এবং password hash Neon PostgreSQL-এর customers টেবিলে থাকে; সাধারণ website redeploy এ table/data reset হয় না।
- Login token browser-এর localStorage-এ bazarGhorCustomerToken key-তে থাকে এবং server ৩০ দিনের rolling session refresh করে।
- সাময়িক network/Render error হলে saved token মুছে ফেলা হয় না; শুধুমাত্র confirmed authentication rejection-এ নতুন করে login করতে হয়।
- Render-এর JWT_SECRET একই রাখুন। Routine deployment-এর সময় এই secret বদলাবেন না, কারণ এটি বদলালে আগের login token আর যাচাই করা যাবে না।
- Browser storage clear, private browsing বা app/device data মুছে ফেললে session token হারাতে পারে; তবে database-এর customer account মুছে যায় না এবং একই email/phone ও password দিয়ে আবার login করা যায়।

সিক্রেট সুরক্ষা:
- আসল .env কখনো GitHub-এ commit/push করবেন না।
- API key, DATABASE_URL, JWT_SECRET, admin password বা payment details chat/screenshot/log-এ প্রকাশ করবেন না।
- শুধু placeholder .env.example GitHub-এ রাখা যাবে।
- Render-এ secret values Dashboard → Environment থেকে পরিচালনা করুন।

NPM scripts:
- npm start       Production server
- npm run dev     Local watch mode
- npm run check   Backend, frontend inline JavaScript, assets, page links ও PWA manifest validation
- npm run build   Production pre-deploy validation
- npm run db:setup Initial database schema setup utility

Database notes:
- Existing production records এবং existing schema রাখা হবে।
- নতুন schema প্রয়োজন হলে কেবল backward-compatible, idempotent migration যোগ করতে হবে।
- Server startup-এ বর্তমান migration runner চালু হয়।
- Production database-এ destructive reset/drop/truncate চালাবেন না।
- database/schema.sql এবং migration files edit করার আগে live schema-এর সঙ্গে তুলনা করুন।

Payment protection:
- বিদ্যমান checkout, payment gateway, transaction creation/verification এবং payment API logic এই upgrade scope-এ পরিবর্তন করা হয়নি।
- Payment/refund operation test করতে real money ব্যবহার করবেন না।
- Payment-related পরিবর্তন দরকার হলে আলাদা অনুমোদন, provider sandbox ও review ছাড়া এগোবেন না।

Admin ও Supplier:
- Admin login: /pages/admin.html
- Admin dashboard: /pages/dashboard.html
- Store settings: /pages/settings.html
- Supplier operations: /pages/supplier-center.html
- Supplier onboarding information: /pages/supplier-register.html
- Supplier login: /pages/supplier-login.html

CI/CD ও Render:
- GitHub Actions main push এবং main-এ Pull Request-এ validation চালায়।
- CI npm ci, npm run check, npm run build এবং PWA manifest JSON check করে।
- Render service main branch auto-deploy ব্যবহার করে।
- Successful deployment-এর জন্য Render build status ও server startup logs যাচাই করুন।
- Database migrations additive/idempotent হতে হবে, যাতে পুরোনো data অক্ষত থাকে।

পরিবর্তনের নীতি:
- বাজার ঘরের নাম, ব্যক্তিগত logo এবং existing icon files অক্ষত রাখুন।
- Daraz-এর marketplace usability pattern থেকে inspiration নেওয়া যাবে, কিন্তু Daraz-এর নাম/logo/asset ব্যবহার করা যাবে না।
- Existing route, database schema, folder architecture এবং customer URLs অকারণে বদলাবেন না।
- কোনো screen বা feature demo-only হলে সেটিকে production-ready বলে উপস্থাপন করবেন না।


অ্যাডমিন ডেটা ব্যবস্থাপনা ও নিরাপদ Delete:
- Categories: কোনো পণ্যে ব্যবহৃত না হলে স্থায়ীভাবে Delete করা যায়; পণ্য যুক্ত থাকলে আগে category পরিবর্তন করুন অথবা Deactivate করুন।
- Services, Reviews, Messages এবং পরিষ্কার (history-free) Customer/Supplier login account স্থায়ীভাবে Delete করা যায়।
- Product স্থায়ীভাবে Delete করতে হলে আগে Archive করতে হবে এবং তার সঙ্গে order item, review, supplier বা stock history থাকা যাবে না।
- Supplier profile স্থায়ীভাবে Delete করতে হলে আগে Deactivate করুন এবং supplier account/product/order/message history শূন্য থাকতে হবে।
- Customer order/support/return/refund/review history, product order/review/stock history এবং supplier order history থাকলে সংশ্লিষ্ট profile archived/inactive রাখতে হবে।
- Orders, Payments, Transaction references, Returns/Refunds, Stock movement ledger এবং Admin security/audit logs স্থায়ীভাবে Delete করা হয় না। প্রয়োজনে এগুলো Hide/Archive/Restore করা হয়, যাতে হিসাব ও ইতিহাস অক্ষত থাকে।
- Category Management পেজ requireAdmin API দিয়ে সুরক্ষিত।

PWA Install Notice:
- সমর্থিত Chrome/Edge ব্রাউজারে getInstalledRelatedApps() ইনস্টল করা PWA শনাক্ত করতে পারে; app window চালু থাকলে display-mode / navigator.standalone-ও পরীক্ষা করা হয়।
- Install invitation-এর X শুধু বর্তমান page view-এ নোটিশ বন্ধ করে; স্থায়ী install flag রাখা হয় না, যাতে uninstall করার পর browser page পুনরায় খুললে নোটিশ দেখানো যায়।
- সব ব্রাউজারে installed-state detection নেই। বিশেষ করে iPhone Safari browser tab থেকে Home Screen app ইনস্টল আছে কি না নির্ভরযোগ্যভাবে জানা যায় না। তাই unsupported browser-এ install/uninstall শনাক্ত করার নিশ্চয়তা দেওয়া হয় না।


==================================================
RENDER + NEON FREE PLAN: SLEEP, HEALTH CHECKS, AND FILE STORAGE
==================================================

- Render Free Web Service 15 মিনিট inbound traffic না পেলে sleep করে; পরের request এ প্রায় ১ মিনিটের মধ্যে আবার চালু হতে পারে।
- একই Render workspace-এর Free Web Service-গুলো সম্মিলিতভাবে 750 instance-hours/month ব্যবহার করে। এই workspace-এ অন্য Free service-ও আছে, তাই BAZAR GHOR-কে সবসময় ping করে জাগিয়ে রাখা নিরাপদ নয়; এতে shared quota শেষ হতে পারে।
- Neon Free database 5 মিনিট idle হলে compute scale-to-zero করে। এতে database-এর data মুছে যায় না; পরের query-তে compute আবার চালু হয়। Free project-এর 100 CU-hours/month এবং 1 GB storage limit আছে।
- .github/workflows/database-keepalive.yml এখন প্রতি 6 ঘণ্টায় /api/health/db পরীক্ষা করে। এটি health monitor, continuous keepalive নয়; sleep পুরোপুরি বন্ধ করে না।
- Render Dashboard-এ BAZAR-GHOR service-এর Settings → Health Check Path-এ /api/health সেট করুন। এটি backend deploy health পরীক্ষা করে, idle sleep বন্ধ করে না।
- Admin upload endpoints product image, 3D GLB model ও 360-degree frame local uploads directory-তে লেখে। Render Free filesystem ephemeral; restart, redeploy বা spin-down-এর পরে এসব uploaded file হারাতে পারে। Persistent media storage-এর জন্য Cloudflare R2/অন্য object storage credentials বা paid persistent disk দরকার। Credentials না পাওয়া পর্যন্ত এটি সম্পূর্ণ সমাধান করা হয়নি।
- Neon project delete/recreate করবেন না শুধু cold start ঠিক করার জন্য। Scale-to-zero স্বাভাবিক; database records সেখানেই থাকে।


==================================================
ADMIN PAGE SECURITY + MERCHANT PAYMENT SAFETY
==================================================

- /pages/admin.html হলো শুধু Admin Login page; এটি public থাকবে।
- Dashboard, Orders, Products, Payments, Customers, Reports, Inventory, Support এবং অন্যান্য Admin workspace HTML page এখন server-side Admin cookie + active Admin record যাচাই ছাড়া serve হবে না।
- Storefront-এর public navigation-এ Admin link নেই। Admin login URL public হলেও Dashboard/API access-এর জন্য valid Admin session দরকার।
- bKash ও Nagad manual transaction verification code আছে, কিন্তু official Merchant number না থাকা পর্যন্ত payment option storefront-এ disabled থাকবে এবং API-ও অনলাইন payment order reject করবে।
- Official Merchant destination configure করতে Render → BAZAR-GHOR → Environment-এ BKASH_MERCHANT_NUMBER এবং/অথবা NAGAD_MERCHANT_NUMBER set করুন। Personal Send Money number ব্যবহার করবেন না; number customer-দের দেখানো হবে, তাই এটি প্রকাশের জন্য অনুমোদিত Merchant destination হতে হবে।
- Admin Merchant portal-এ transaction সত্যি এসেছে কি না যাচাই করার পরেই manual payment review দিয়ে Paid করুন।
- পুরোনো hardcoded WhatsApp fallback number সরানো হয়েছে। Admin Settings-এ অনুমোদিত Business WhatsApp নম্বর না দেওয়া থাকলে fallback ব্যক্তিগত নম্বর দেখানো হবে না।
