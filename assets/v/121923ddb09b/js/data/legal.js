/**
 * Legal page content.
 *
 * The originals hold this as data inside the page components and never
 * translate it, so it is data here too, extracted rather than retyped. Editing
 * these means editing the policy, so treat it as a legal document.
 */

export const TOS_SECTIONS = [
  {
    "id": 1,
    "icon": "file-text",
    "title": "General Information",
    "content": [
      {
        "label": "Company Name",
        "value": "Coritan LLC"
      },
      {
        "label": "Registered Address",
        "value": "382 NE 191st St #423171, Miami, FL 33179, US"
      },
      {
        "label": "Contact Information",
        "value": "support@mcserverhost.com"
      },
      {
        "label": "Jurisdiction",
        "value": "Florida, United States"
      }
    ],
    "description": "MCServerHost is a trading name of Coritan LLC. These terms apply to all users of MCServerHost services, including but not limited to individuals, organizations, and businesses. By creating an account or using our services, you acknowledge that you have read, understood, and agree to these terms."
  },
  {
    "id": 2,
    "icon": "server",
    "title": "Services",
    "description": "Coritan LLC specializes in providing Minecraft server hosting services. Our platform is designed to offer scalable and reliable server solutions for personal and professional use.",
    "subsections": [
      {
        "title": "Free Plan",
        "content": "Each account may hold one free server. A free server goes to sleep when nobody has been on it for a few minutes (currently five, sooner while its machine is under heavy load, and never in the first ten minutes after it starts), so that its memory can serve other users. A sleeping server keeps all of its files. Users wake it by joining it or by pressing Start in the control panel; when its machine is busy, the start may wait in a queue. A free server's activity is the later of the last time a player joined it and the last time it was started. After 3 days without activity we email the owner a reminder. After 5 days without activity the server is suspended: the owner can reactivate it free of charge from the control panel, and the email says how many days are left before it would be deleted. After 7 days without activity a suspended free server is deleted with all of its files. These are the periods in force now. We set them by how much storage we have, so we may lengthen or shorten them, and this section always states the current ones. A free server that holds an active paid add-on, or a boost level that keeps its world, is not deleted for inactivity while it does."
      },
      {
        "title": "Paid Plans",
        "content": "Paid plans are billed based on the selected billing cycle (weekly, monthly, quarterly, or yearly). Users have the flexibility to upgrade or downgrade their plans as needed. Billing continues as long as the subscription is active, regardless of whether the server is turned on or off."
      }
    ]
  },
  {
    "id": 3,
    "icon": "users",
    "title": "Account Setup",
    "list": [
      "Users must provide a valid username, email address, and password to create an account.",
      "It is the user's responsibility to keep their account credentials secure. Sharing login details is strictly prohibited.",
      "Users must be at least 13 years old to use our services."
    ]
  },
  {
    "id": 4,
    "icon": "alert-triangle",
    "title": "Usage Limits",
    "description": "Our services operate under a fair use policy to ensure that all users have access to reliable resources:",
    "subsections": [
      {
        "title": "Storage",
        "content": "Each plan includes the storage allocation listed on that plan. Users may request an increase at any point by contacting our support team. Storage space is intended solely for files related to Minecraft servers. Storing unrelated files is prohibited and may result in account suspension. Free plans have fixed storage limits as specified in the plan details."
      },
      {
        "title": "CPU Usage",
        "content": "Excessive CPU usage that disrupts the performance of other users' servers is not allowed. Users must monitor and manage their CPU usage to avoid prolonged 100% utilization."
      }
    ],
    "prohibitedTitle": "Users must not:",
    "prohibited": [
      "Host illegal content or materials",
      "Use cracked, nulled, or pirated software",
      "Engage in activities that violate applicable laws or regulations"
    ]
  },
  {
    "id": 5,
    "icon": "shield",
    "title": "Content Liability and Abuse Reporting",
    "description": "Coritan LLC provides server hosting infrastructure and is not responsible for the content, software, or activities conducted by users on their servers.",
    "subsections": [
      {
        "title": "No Liability for User Content",
        "content": "Users are solely responsible for all content, software, plugins, mods, worlds, and any other materials they upload, create, or run on their servers. Coritan LLC does not monitor, endorse, or assume liability for any user-generated content or third-party software installed on user servers. Users agree to indemnify and hold Coritan LLC harmless from any claims, damages, or legal actions arising from their use of our services or the content they host."
      },
      {
        "title": "Abuse and Misconduct Reporting",
        "content": "While we do not actively monitor user content, we take reports of abuse, illegal activity, or violations of our Terms of Service seriously. If you become aware of any server hosting illegal content, engaging in harmful activities, or violating our terms, please report it to our support team at support@mcserverhost.com. We will investigate all reports promptly and take appropriate action, which may include service suspension or termination, in accordance with our policies and applicable laws."
      }
    ]
  },
  {
    "id": 6,
    "icon": "wallet",
    "title": "Payment and Billing",
    "subsections": [
      {
        "title": "Payment Methods",
        "list": [
          "PayPal",
          "Debit and credit cards",
          "Local payment options (available in some regions)"
        ]
      },
      {
        "title": "PayPal Payments",
        "content": "Payments made with PayPal are received by CORITAN APAC LIMITED, a company registered in Hong Kong (registration number 80728426) at Flat 2304, 23/F Ho King Comm Centre, 2-16 Fa Yuen Street, Mong Kok, Hong Kong. PayPal shows that company's name on the payment. These terms and our Refund Policy apply to a payment made with PayPal as they do to any other payment."
      },
      {
        "title": "Billing Policies",
        "content": "Services are billed according to the selected subscription cycle. Users must ensure they have sufficient credit or valid payment methods in their accounts to avoid service interruptions. Whether a payment can be refunded, and how to ask, is set out in our Refund Policy, which forms part of these terms."
      }
    ]
  },
  {
    "id": 7,
    "icon": "clock",
    "title": "Uptime Guarantee",
    "content": [
      "Coritan LLC guarantees 99.9% uptime for all paid plans. In the rare event that we fail to meet this standard, affected users will receive compensation in the form of credit equal to 10 times the amount of downtime experienced.",
      "The uptime guarantee does not apply to free servers, which may experience interruptions as resources are reallocated to meet demand."
    ]
  },
  {
    "id": 8,
    "icon": "mail",
    "title": "Support",
    "description": "Our support team is available to assist users through the following channels:",
    "list": [
      "Discord: Join our community server for real-time assistance",
      "Email: Contact us at support@mcserverhost.com"
    ],
    "note": "Support is provided for issues related to our services and infrastructure. We do not offer support for third-party plugins, mods, or custom configurations."
  },
  {
    "id": 9,
    "icon": "alert-triangle",
    "title": "Data Loss",
    "content": "Coritan LLC is not liable for any loss of data resulting from user actions, hardware failure, or service interruptions. Users are strongly encouraged to maintain regular backups of their server data."
  },
  {
    "id": 10,
    "icon": "shield",
    "title": "Service Suspension and Termination",
    "subsections": [
      {
        "title": "Automatic Suspension",
        "list": [
          "A service is suspended when its renewal invoice is still unpaid after a grace period that starts on the due date. Its files are kept while it is suspended, and paying the invoice restores it",
          "A suspended server whose invoice stays unpaid is moved to the free plan after a further holding period. It keeps its world and files, and from then on follows the free plan's rules, including deletion after a period without activity",
          "Any other suspended service whose invoice stays unpaid, such as a dedicated IP address, is ended",
          "We email the date before we move or end a suspended service. The invoice and our emails state the exact dates",
          "Free servers sleep when nobody is on them, and are suspended and then deleted after a period without activity, as described under Services"
        ]
      },
      {
        "title": "Discretionary Suspension",
        "content": "Coritan LLC reserves the right to suspend or terminate any account or service at our discretion for violations of these terms or other activities deemed harmful to our platform or users."
      }
    ]
  },
  {
    "id": 11,
    "icon": "file-text",
    "title": "Changes to Terms of Service",
    "content": "Coritan LLC reserves the right to modify these terms at any time. Changes will take effect immediately upon posting. Users are responsible for reviewing the TOS periodically to stay informed of updates."
  }
];

/*
 * Sections cite each other as "section N (Title)". The number is what a reader
 * scans for and the title is what a test checks it against, so inserting a
 * clause above a cited one fails loudly instead of quietly redirecting the
 * citation to a neighbour.
 *
 * Every named recipient, cookie and retention period below was read from the
 * code that does it: the tracking router and its cleanup job, the org customer
 * lifecycle, the gateway seed and the storefront's CSP. None of it comes from
 * what a policy usually says. When the code changes, change the clause.
 */
export const PRIVACY_SECTIONS = [
  {
    "id": 1,
    "icon": "building",
    "title": "Who We Are",
    "description": "MCServerHost is a trading name of Coritan LLC, which is responsible for the personal data described in this policy. European law calls this role the \"data controller\". This policy covers the MCServerHost website, the control panel and our hosting services. For the content you run on your own server, you are the controller and we act on your instructions; see section 6 (Data on Your Server).",
    "content": [
      {
        "label": "Company Name",
        "value": "Coritan LLC"
      },
      {
        "label": "Registered Address",
        "value": "382 NE 191st St #423171, Miami, FL 33179, US"
      },
      {
        "label": "Privacy Contact",
        "value": "support@mcserverhost.com"
      }
    ]
  },
  {
    "id": 2,
    "icon": "database",
    "title": "Information We Collect",
    "marker": "neutral",
    "description": "Most of this is information you give us directly. The rest is recorded automatically when you use the site or your server.",
    "groups": [
      {
        "subtitle": "Account Information",
        "items": [
          "Username and email address",
          "Password, stored as a salted hash that we cannot reverse",
          "If you sign in with Discord, GitHub, Google or Microsoft: the account identifier and email address that provider shares with us",
          "Optional profile details you choose to add, such as your name, company, phone number or community chat handle",
          "The IP address and browser fingerprint recorded when you sign up, kept to investigate multi-account abuse and payment disputes"
        ]
      },
      {
        "subtitle": "Payment Information",
        "items": [
          "Billing name and address, where your payment provider requires them",
          "For cards and PayPal: a payment token, the card brand and last four digits, or your PayPal email address. Full card numbers go directly to the payment processor and never reach our servers",
          "For cryptocurrency: the deposit address we issue to you and the transaction recorded on the public blockchain",
          "Your invoices, payments, wallet balance, refunds and any payment disputes"
        ]
      },
      {
        "subtitle": "Usage Data",
        "items": [
          "IP address, and the approximate location (country and city) we derive from it",
          "Browser type, operating system, language, screen size and time zone",
          "The pages you visit, how you reached them (referring site and campaign tags), how long you stay and how far you scroll",
          "Sign-in history, and the actions you take in the control panel, such as power actions and console commands",
          "Server usage metrics: CPU, memory, disk and player counts"
        ]
      },
      {
        "subtitle": "Server Content and Communications",
        "items": [
          "The files, worlds, plugins, mods, backups and console output on your server",
          "Support tickets, chat messages and emails you exchange with us",
          "Posts, comments, chat messages, ratings and server listings you publish in the community, which are visible to everyone",
          "Your chats with the assistant on the site, the replies it gave, what it looked up or changed for you, and the thumbs up or down you gave its replies"
        ]
      }
    ]
  },
  {
    "id": 3,
    "icon": "user",
    "title": "How We Use Your Information",
    "definitions": [
      {
        "term": "Account Management",
        "text": "To create and manage your account, authenticate logins, and provide access to our services."
      },
      {
        "term": "Providing the Service",
        "text": "To create, run, back up and delete your servers, bill you for them, send invoices and renewal notices, and suspend or restore services in line with our Terms of Service."
      },
      {
        "term": "Support",
        "text": "To respond to your inquiries and provide assistance, including looking at your server when you ask us to."
      },
      {
        "term": "Chat Assistant",
        "text": "To answer you in the chat assistant on the site and, when you are signed in and confirm a change, to act on your account and servers for you. Our staff and the staff of Coritan LLC read chats, and the ratings you give, to fix the assistant's mistakes and improve its answers."
      },
      {
        "term": "Security and Abuse Prevention",
        "text": "To protect accounts and servers, detect fraud and multi-account abuse, investigate abuse reports and defend payment disputes."
      },
      {
        "term": "Service Improvement",
        "text": "To understand how the site is used and to monitor and enhance the performance of our platform, using the analytics described in section 7 (Cookies and Tracking)."
      },
      {
        "term": "Service Messages",
        "text": "To email you about your account and servers: verification and password resets, invoices and payment reminders, notices about your servers, and replies to your support requests. We send marketing email only to people who opted in to it."
      },
      {
        "term": "Legal Obligations",
        "text": "To keep the records that tax, accounting and consumer law require, and to respond to lawful requests from authorities."
      }
    ],
    "paragraphs": [
      "We do not sell your personal data."
    ]
  },
  {
    "id": 4,
    "icon": "scroll-text",
    "title": "Legal Bases for Processing",
    "description": "If you are in the European Economic Area, the United Kingdom or Switzerland, we may only use your personal data where the law gives us a basis to. These are the ones we rely on:",
    "definitions": [
      {
        "term": "Performance of a Contract",
        "text": "Almost everything in section 3 (How We Use Your Information) is what you asked us to do when you signed up: your account, your servers, billing and support."
      },
      {
        "term": "Legitimate Interests",
        "text": "Keeping the platform secure, preventing fraud and abuse, defending payment disputes, and measuring how the site is used so that we can improve it. You can object to any of this; see section 10 (Your Rights)."
      },
      {
        "term": "Legal Obligation",
        "text": "Keeping accounting and tax records, and answering lawful requests from authorities."
      }
    ]
  },
  {
    "id": 5,
    "icon": "users",
    "title": "Who We Share Your Data With",
    "description": "We share personal data only with the companies that help us run the service, and only what each one needs for its job. None of them may use it for their own purposes, except where their own privacy policy applies to you directly, as it does when you pay or sign in through them.",
    "definitions": [
      {
        "term": "Stripe",
        "text": "Processes card payments. When you pay by card, your card details go directly to Stripe together with your name, email address, billing address and the amount, and Stripe screens the payment for fraud. We receive back a payment token and the card's brand and last four digits."
      },
      {
        "term": "Square",
        "text": "Processes card payments in US dollars. When you pay by card with Square, your card details go directly to Square from the card form on the page, together with the amount and your billing details, and Square screens the payment for fraud. We send Square the amount, your email address and reference numbers for the payment. We receive back a payment ID and the result of the payment."
      },
      {
        "term": "PayPal",
        "text": "Processes PayPal payments. You authorise the payment on PayPal's site; we receive the email address on your PayPal account and a transaction reference."
      },
      {
        "term": "Blockchain Networks",
        "text": "Cryptocurrency payments are made to a deposit address we issue and are recorded on a public blockchain, which anyone can read. We use third-party blockchain node and indexing providers to detect deposits; they see the deposit address and the transaction, not your account."
      },
      {
        "term": "Google Analytics",
        "text": "Google LLC measures how the site is used for us: the pages you view, your device and browser, your approximate location and how you arrived. Its code loads after you first use the page, or a few seconds after the page loads. Until you accept analytics cookies it receives page views with no cookie and no identifier. See section 7 (Cookies and Tracking) for the cookies it sets and how to change your choice."
      },
      {
        "term": "Advertising Platforms",
        "text": "Google Ads, Meta, TikTok, Microsoft Advertising, Reddit and X, whichever we have turned on, so we can see which ads lead to orders and sign-ups. If you accept marketing cookies they receive your page views, and when you buy or sign up they receive that event. After an order, our servers send the order to the same platforms with your email address hashed, but only if you accepted marketing cookies when you ordered. If you did not, only Google Analytics and Google Ads receive a count, with no personal data."
      },
      {
        "term": "Cloudflare Turnstile",
        "text": "Cloudflare, Inc. checks that sign-in, sign-up, password reset and checkout are being used by a person rather than a script. It receives your IP address and browser characteristics when the check runs."
      },
      {
        "term": "Discord, GitHub, Google and Microsoft",
        "text": "Only if you choose to sign in with one of them. The provider tells us who you are (an account identifier and email address) and learns that you signed in to MCServerHost. You can unlink a provider from your account at any time."
      },
      {
        "term": "Discord (Community Chat)",
        "text": "Messages you post in the community chat on the site are relayed to the public channels of our Discord server under your chat handle, and messages from those channels are shown on the site. Discord Inc. holds a copy of those messages under its own privacy policy."
      },
      {
        "term": "Anthropic",
        "text": "Anthropic, PBC runs the AI model behind the chat assistant. What you write in the chat, the assistant's replies, and what it looks up for you to answer (such as your server's logs, files, plans or invoices) are sent to Anthropic to produce each answer. Your password, payment details and other secrets are never sent."
      },
      {
        "term": "Infrastructure Providers",
        "text": "Our platform and your servers run on hardware in data centres operated by infrastructure providers in the regions listed in section 12 (Where Your Data Is Stored). They supply facilities and hardware and do not use your data for their own purposes."
      },
      {
        "term": "Authorities and Legal Claims",
        "text": "We disclose data when the law requires it, or where necessary to establish or defend a legal claim, including a payment dispute raised with your bank or card network. In a payment dispute, the evidence may include your sign-in history and server activity."
      },
      {
        "term": "A Successor Business",
        "text": "If Coritan LLC is merged or acquired, your data may be transferred to the new owner, who must honour this policy."
      }
    ]
  },
  {
    "id": 6,
    "icon": "server",
    "title": "Data on Your Server",
    "marker": "neutral",
    "description": "Your server is yours. You decide what runs on it and what it stores, including personal data about the players who join it: Minecraft usernames and UUIDs, IP addresses in logs, chat messages and whatever your plugins record. For that data you are the controller and we are your processor: we store and run it on your instructions and do not use it for our own purposes.",
    "items": [
      "We access the contents of your server only when you ask us to for support, to investigate an abuse report or a security incident, or when the law requires it",
      "Your files live in the region you chose when creating the server; backups are stored on our own storage, not with a third party",
      "You can download your files and backups from the control panel at any time",
      "A server you list in the community shows everyone the details you choose to publish (address, description, player count)",
      "You are responsible for telling your players how their data is handled and for complying with the laws that apply to your server"
    ]
  },
  {
    "id": 7,
    "icon": "info",
    "title": "Cookies and Tracking",
    "marker": "neutral",
    "description": "We use cookies and browser storage to keep you signed in, to remember your preferences, and to measure how the site is used. This is what is set, and by whom:",
    "definitions": [
      {
        "term": "Sign-in and Preferences",
        "text": "Your sign-in token, language, currency and other preferences are kept in your browser's local storage until you sign out or clear it. They are sent only to our own servers."
      },
      {
        "term": "Our Own Analytics (_ct_sid)",
        "text": "A first-party cookie that lasts 30 minutes and ties together the pages you view in one visit. It feeds our own visitor statistics, which stay on our servers and are kept for the periods in section 8 (Data Retention)."
      },
      {
        "term": "Visitor ID (_ct_vid)",
        "text": "A first-party cookie that holds a random number so we can tell a returning browser from a new one. It lasts one year and feeds our own visitor statistics."
      },
      {
        "term": "Where You Came From (_ct_attr)",
        "text": "A first-party cookie that records the link or search that brought you here: the source, medium and campaign in the link, and the ad click ID if there was one. It lasts 90 days and tells us which channel an order or sign-up came from. Only our servers can read it."
      },
      {
        "term": "Referral Code (_ct_ref)",
        "text": "A first-party cookie that keeps the referral code from a link you followed, so the person who shared it can be thanked after your first paid order. It lasts 30 days and is set only while we run a referral program."
      },
      {
        "term": "Your Cookie Choice (_ct_consent)",
        "text": "A first-party cookie that remembers what you chose in the cookie banner. It lasts six months."
      },
      {
        "term": "Google Analytics (_ga, _ga_*)",
        "text": "Set by Google to tell a returning visitor from a new one, and only if you accept analytics cookies. They last up to two years. Google receives your page views, device details and approximate location, and processes them under Google's privacy policy."
      },
      {
        "term": "Advertising Cookies (_gcl_*, _fbp, _fbc, _ttp, _uetsid, _uetvid, _rdt_uuid)",
        "text": "Set by Google Ads, Meta, TikTok, Microsoft Advertising and Reddit, whichever we have turned on, and only if you accept marketing cookies. They recognise your browser after you click an ad so that the platform can count the order. They last from one day to 13 months, depending on the platform."
      },
      {
        "term": "Payment and Security Providers",
        "text": "Stripe sets fraud-prevention cookies (__stripe_mid, __stripe_sid) on pages with a payment form, PayPal sets its own when its button is shown, and Cloudflare may set one when a Turnstile check runs. Each is governed by that provider's privacy policy."
      }
    ],
    "paragraphs": [
      "Where the law asks for it, as in the European Economic Area, the United Kingdom and Switzerland, analytics and marketing cookies stay off until you accept them. Elsewhere they are on until you opt out. You can change your choice at any time with Cookie settings in the footer. If your browser sends Global Privacy Control, we never turn marketing cookies on, whatever you choose. You can also block or delete cookies in your browser settings. The site keeps working without the analytics and marketing cookies; you will need to sign in again if you clear local storage. You can also object to analytics altogether under section 10 (Your Rights)."
    ]
  },
  {
    "id": 8,
    "icon": "clock",
    "title": "Data Retention",
    "description": "We keep personal data only as long as we need it for the purposes above. The main periods are:",
    "definitions": [
      {
        "term": "Account Data",
        "text": "Retained as long as your account remains active. When you delete your account, your profile is anonymised immediately; see section 10 (Your Rights)."
      },
      {
        "term": "Server Data",
        "text": "Deleted within 14 days (paid plans) or 7 days (free plans) of server cancellation."
      },
      {
        "term": "Communication Data",
        "text": "Retained for up to one year for support purposes."
      },
      {
        "term": "Assistant Chats",
        "text": "Kept for up to one year after the last message, then deleted. They are deleted when you close your account, and you can ask us to delete them sooner."
      },
      {
        "term": "Usage Data",
        "text": "Individual page views are kept for 90 days and visit records for 180 days. After that only aggregate statistics remain, which no longer identify anyone."
      },
      {
        "term": "Sign-in and Activity History",
        "text": "Sign-in history and control panel activity are kept for up to two years, so that we can investigate a security incident or answer a payment dispute."
      },
      {
        "term": "Billing Records",
        "text": "After your account is closed, we keep invoices, payments, refunds and dispute records for as long as accounting and tax rules and card network dispute windows require. The same applies to the sign-up details we keep as evidence for disputes. Card disputes can be raised up to 540 days after a charge."
      },
      {
        "term": "Logs",
        "text": "Records of the emails we send you and of changes made to your account are kept for up to two years."
      }
    ]
  },
  {
    "id": 9,
    "icon": "shield",
    "title": "Security Measures",
    "description": "We employ industry-standard measures to protect your data:",
    "items": [
      "Data encryption (at rest and in transit)",
      "Passwords stored as salted hashes, never in a readable form",
      "Optional two-factor authentication on your account, under Profile Settings",
      "Regular security audits and updates",
      "Restricted access to personal information: our staff see your data only when a support request, billing question or abuse investigation requires it"
    ],
    "paragraphs": [
      "No system is perfectly secure. If we learn of a breach that puts your personal data at risk, we will tell you, and notify the relevant supervisory authority, within the time the law requires."
    ]
  },
  {
    "id": 10,
    "icon": "user-check",
    "title": "Your Rights",
    "description": "You have the following rights over your personal data. In the European Economic Area, the United Kingdom and Switzerland they are guaranteed by the GDPR; residents of California and other US states with privacy laws have equivalent rights of access, deletion and correction, and the right not to be treated differently for using them. We extend all of them to every user, wherever you live.",
    "definitions": [
      {
        "term": "Access",
        "text": "Ask us to confirm what personal data we hold about you and to give you a copy of it, along with where it came from, what we use it for and who we have shared it with."
      },
      {
        "term": "Download (Portability)",
        "text": "Receive the data you have given us in a common machine-readable format such as JSON or CSV, so that you can take it elsewhere. This covers your account details, invoices, payment history and support conversations. Your server files and backups are yours to download from the control panel at any time."
      },
      {
        "term": "Correction",
        "text": "Have inaccurate or incomplete data corrected. You can change your name, chat handle and password yourself under Profile Settings; to change the email address on your account, contact us."
      },
      {
        "term": "Erasure",
        "text": "Delete your account under Profile Settings → Danger Zone → Delete Account, after cancelling your servers and settling any unpaid invoice. We erase your profile (email address, name, password and other details) immediately, sign out every session and remove any linked social sign-in. Invoices and payment records are kept for the period in section 8 (Data Retention), as accounting law requires."
      },
      {
        "term": "Restriction and Objection",
        "text": "Ask us to pause the use of your data while a request is being resolved, and object to processing that relies on our legitimate interests, including analytics."
      },
      {
        "term": "Automated Decisions",
        "text": "We may automatically suspend a server or an account when a payment fails, a payment dispute is opened or abuse is detected. You can ask a person to review any such decision."
      },
      {
        "term": "Complain",
        "text": "Lodge a complaint with the data protection authority in the country where you live or work. We would welcome the chance to address your concern first."
      }
    ]
  },
  {
    "id": 11,
    "icon": "mail",
    "title": "Exercising Your Rights",
    "marker": "neutral",
    "description": "Deleting your account is something you can do yourself. For any other right, email support@mcserverhost.com from the address on your account, or open a support ticket while signed in. Then:",
    "list": [
      "We may ask you to confirm your identity before acting, so that nobody else can obtain or erase your data",
      "We respond within one month. A complex request may take up to two months more, and we will tell you if so",
      "Requests are free. We may decline, or charge a reasonable fee for, requests that are clearly unfounded or repeated",
      "If we cannot fully meet a request, for example because the law requires us to keep a record, we will explain why"
    ]
  },
  {
    "id": 12,
    "icon": "globe",
    "title": "Where Your Data Is Stored",
    "marker": "neutral",
    "description": "Coritan LLC is based in the United States, and our databases are hosted there. Your server and its files live in the data centre region you chose when creating it. The regions on offer are shown when you order; they are currently in:",
    "list": [
      "United States",
      "United Kingdom",
      "Germany",
      "Singapore"
    ],
    "paragraphs": [
      "If you use MCServerHost from the European Economic Area, the United Kingdom or Switzerland, your account and billing data is transferred to the United States, whose data protection laws differ from those of your country. We rely on the safeguards the law provides for this: the transfer is necessary to provide the service you asked for, and where a provider in section 5 (Who We Share Your Data With) is certified under the EU-US Data Privacy Framework we rely on that certification, and otherwise on the European Commission's Standard Contractual Clauses. You can ask us for details of these safeguards."
    ]
  },
  {
    "id": 13,
    "icon": "users",
    "title": "Children",
    "content": [
      "You must be at least 13 years old to hold an MCServerHost account, and we do not knowingly collect personal data from anyone younger. If you are under the age at which you can agree to online services where you live (16 in some European countries), you need a parent's or guardian's permission to use MCServerHost.",
      "If you believe a child has given us personal data without that permission, contact us and we will delete it."
    ]
  },
  {
    "id": 14,
    "icon": "arrow-right-left",
    "title": "Moving From Our Old Website",
    "marker": "neutral",
    "description": "MCServerHost used to run on an older website. Your account can move from there to here in two ways. You can move it yourself, and then nothing moves until you choose to. We can also move an account for you when it owns no server on the old website. In both cases the old website sends us:",
    "items": [
      "Your username, email address, and first and last name",
      "Your password, as the salted hash the old website stored. If you already have an account here with the same email address, that account keeps its own password",
      "Whether you verified your email address there, and when",
      "Your forum profile: profile picture, banner, role and description",
      "Which of Discord, GitHub, Google and Microsoft you used to sign in there, and your account number with each of them, so that the same sign-in works here",
      "The reference to your customer record at Stripe, so that the cards you saved there appear in your account here",
      "Your balances in US dollars, USDC, USDT and SOL",
      "The date you created the account and the date you last signed in there"
    ],
    "paragraphs": [
      "We add those balances to your wallet here as credit in US dollars, converted once at the moment of the move. We keep a record of the move with your account: your old username and account number, when you moved, what we credited and which sign-in providers you used. When you move yourself and the move creates your account here, we also record the IP address and browser fingerprint you moved from, as we do when you sign up. When we move an account for you, nobody is signing up, so we record neither.",
      "We move an account for you only when it owns no server on the old website, has no active subscription and owes nothing there. We email you at the address on the account to say it moved, what came with it and how to sign in. That email also tells you about the new website, and you can stop news and offers with one click. You will still get emails about your account and your services. We move accounts so that your balance and your sign-in are not lost when the old website closes. If you do not want an account here, close it from your profile or email support@mcserverhost.com.",
      "The old website locks the old account when it is moved, so that nothing can change its balances. Once we tell it the move is complete, it sets those balances to zero and removes the stored password, the two-factor secret, the sign-in tokens and the API keys of the old account. It keeps the rest of the old record, such as your username, email address and invoices, until the old website closes. If money reaches your old account after that, or someone disputes a payment made there, the old website tells us the amount, the payment provider and its reference, and our staff settle it by hand.",
      "We also move the longer opening posts from the old forum to our community, whether or not their authors move their accounts. Each keeps its title, tags and view count; replies and shorter threads do not move. Until its author moves their account, each post shows them under the name they used on the old forum (or a generated name when that name cannot be shown, such as an email address), with the profile picture, banner and role the old forum showed. These author profiles hold only what the old forum showed in public, never an email address or a password. When the author moves their account, the posts and the profile join it. To have a moved post or author profile removed, email support@mcserverhost.com."
    ]
  },
  {
    "id": 15,
    "icon": "file-text",
    "title": "Changes to This Policy",
    "content": "We may update this policy as the service changes. The current version is always at this address, with the date it was last updated at the top. If a change materially affects your rights or what we collect, we will draw attention to it on the site."
  }
];

export const REFUND_SECTIONS = [
  {
    "id": 1,
    "icon": "file-text",
    "title": "General Policy",
    "paragraphs": [
      "Coritan LLC strives to provide the best possible service. All sales are generally considered final. However, we understand that circumstances may arise where a refund is appropriate.",
      "Refund requests are reviewed by our team on a case-by-case basis against the rules on this page. We aim to resolve every request within 3-5 business days."
    ]
  },
  {
    "id": 2,
    "icon": "check",
    "title": "Refund Eligibility",
    "description": "You may be eligible for a refund under the following circumstances:",
    "list": [
      "Service was not delivered as described or is fundamentally non-functional",
      "Duplicate or accidental charges occurred due to a system error",
      "Extended downtime exceeding our 99.9% uptime guarantee (for paid plans)"
    ]
  },
  {
    "id": 3,
    "icon": "clock",
    "title": "Timeframes",
    "definitions": [
      {
        "term": "New Subscriptions",
        "text": "Refund requests for new subscriptions must be submitted within 24 hours of the initial purchase. After this window, refunds may be issued as account credit at our discretion."
      },
      {
        "term": "Renewal Payments",
        "text": "Refunds for automatic renewal charges must be requested within 48 hours of the charge. We recommend cancelling your subscription before the renewal date if you no longer need the service."
      },
      {
        "term": "Wallet Deposits",
        "text": "Funds deposited into your account wallet by card or PayPal are non-refundable once used. Unused wallet balance may be refunded upon request, subject to processing fees. Cryptocurrency deposits are never refundable; see section 5."
      }
    ]
  },
  {
    "id": 4,
    "icon": "alert-triangle",
    "title": "Non-Refundable Items",
    "description": "The following are not eligible for refunds",
    "marker": "cross",
    "list": [
      "Services terminated due to Terms of Service violations",
      "Unused time after a voluntary cancellation, which is credited to your account wallet instead (see section 6)",
      "Free plan services or promotional credits",
      "Cryptocurrency deposits, in any form and regardless of when they were made",
      "Chargebacks initiated without first contacting our support team",
      "Services where significant usage has occurred (determined at our discretion)"
    ]
  },
  {
    "id": 5,
    "icon": "coins",
    "title": "Cryptocurrency Payments",
    "marker": "cross",
    "description": "Cryptocurrency deposits are always non-refundable.",
    "paragraphs": [
      "A cryptocurrency payment is an on-chain transfer that we cannot reverse, and its value can change between the moment it is sent and the moment it is reviewed. For that reason funds added to your wallet by cryptocurrency cannot be refunded to a card, to a bank, to a wallet address or in any other form, whether or not the balance has been used.",
      "Cryptocurrency deposits remain available as account credit for future orders and renewals. Please only deposit what you intend to spend."
    ]
  },
  {
    "id": 6,
    "icon": "info",
    "title": "Cancellation",
    "marker": "neutral",
    "description": "You may cancel a service at any time from your account dashboard, either now or at the end of the period you paid for. When you cancel:",
    "list": [
      "If you cancel now, the paid plan ends straight away, and the unused part of the paid billing period, less one day, is credited to your account wallet, where it can pay for other services or a future order",
      "If you cancel at the end of the period, the service keeps running until the period ends and does not renew. You can take the cancellation back until then",
      "When the paid plan ends, a server moves to the free plan and keeps its world and files. Any other service ends",
      "No further charges are made for the cancelled plan",
      "A server on the free plan follows the free plan's rules in our Terms of Service, including deletion after a period without activity. Deleting a server from its control panel removes it and its files at once"
    ],
    "paragraphs": [
      "A cancellation credit is not a refund: it stays in your wallet. If you believe you are entitled to money back under this policy, open a billing ticket and ask for a refund instead of cancelling."
    ]
  },
  {
    "id": 7,
    "icon": "mail",
    "title": "How to Request a Refund",
    "description": "Refunds are asked for in a support ticket to our billing team, and a member of the team reviews every request before anything is paid out:",
    "list": [
      "Open a support ticket in the Billing department. On a paid invoice in your account, Open a billing ticket fills in the department and the invoice number for you",
      "Tell us which invoice it is, which part of this policy applies and what happened",
      "We answer in the ticket, usually within 3-5 business days, and email you when a refund is sent"
    ],
    "paragraphs": [
      "There is no refund button on the invoice: our billing team checks each request against this policy before it decides. If you cannot sign in to open a ticket, email our support team with the invoice number and a brief explanation instead.",
      "Approving a refund of a service's invoice ends that service immediately. Approved refunds are returned to the original payment method; processing times vary by bank or payment provider (typically 5-10 business days). Where this policy allows a refund as account credit, it is added to your wallet instead."
    ]
  }
];
