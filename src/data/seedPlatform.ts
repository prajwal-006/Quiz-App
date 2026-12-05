import type { Exam, MockTest, PassPlan, SiteSettings, Subject } from '../types/platform';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteTitle: 'Prashna',
  heroHeadline: 'Master competitive exams with precision mock tests and instant analytics.',
  heroSubtitle:
    'Attempt Free Sample mocks right away across UPSC CSE, Banking, and custom exams—then unlock every Full-Length, Sectional, and Subject-Wise test with a single unlimited pass.',
  announcementText:
    'New UPSC CSE & Banking 2026 mock series live — try 2 Free Sample tests instantly.',
  showAnnouncement: true,
  freeTrialLimit: 2,
  maintenanceMode: false,
};

export const DEFAULT_PASS_PLANS: PassPlan[] = [
  {
    id: 'pass_15d',
    name: '15-Day Unlimited Pass',
    description: 'Ideal for rapid pre-exam revision across all full-length and sectional mocks.',
    priceInr: 100,
    durationDays: 15,
    isActive: true,
    isPopular: false,
    sortOrder: 1,
    highlights: [
      'Unlimited access to every Exam, Subject & Mock Test',
      'Timed Exam Mode & Untimed Practice Mode',
      'Negative-marking scorecard, rank & weak-area diagnosis',
      '15 full days validity — zero auto-renewal',
    ],
  },
  {
    id: 'pass_30d',
    name: '30-Day Unlimited Pass',
    description: 'Complete month-long preparation across every exam track and newly added tests.',
    priceInr: 200,
    durationDays: 30,
    isActive: true,
    isPopular: true,
    sortOrder: 2,
    highlights: [
      'Unlimited access to all current & upcoming exams',
      'Full-Length, Sectional & Subject-Wise mock series',
      'Recharts percentile, topper comparison & topic breakdown',
      '30 full days validity — stacks cleanly on renewal',
    ],
  },
];

export const SEED_EXAMS: Omit<Exam, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'upsc_cse',
    name: 'UPSC CSE Prelims',
    shortCode: 'UPSC CSE',
    description:
      'General Studies Paper I & II mock tests modeled on UPSC negative-marking standards across Polity, Economy, Modern History, and Environment.',
    badgeText: 'Civil Services',
    coverKey: 'indian_history',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'banking_exams',
    name: 'Banking Exams (IBPS & SBI PO)',
    shortCode: 'BANKING',
    description:
      'High-speed Quantitative Aptitude, Logical Reasoning, and Banking Awareness mocks built for IBPS PO, SBI PO, and RBI Grade B.',
    badgeText: 'PO & Clerk',
    coverKey: 'economics_finance',
    isActive: true,
    sortOrder: 2,
  },
];

export const SEED_SUBJECTS: Omit<Subject, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'sub_upsc_polity',
    examId: 'upsc_cse',
    name: 'Indian Polity',
    description: 'Constitution, Parliament, Fundamental Rights, Judiciary & Federalism.',
    sortOrder: 1,
  },
  {
    id: 'sub_upsc_economy',
    examId: 'upsc_cse',
    name: 'Indian Economy',
    description: 'Monetary policy, Fiscal deficit, Inflation, Banking & External Sector.',
    sortOrder: 2,
  },
  {
    id: 'sub_upsc_history',
    examId: 'upsc_cse',
    name: 'Modern History & Culture',
    description: 'Freedom struggle, architecture, reform movements & constitutional evolution.',
    sortOrder: 3,
  },
  {
    id: 'sub_upsc_geo',
    examId: 'upsc_cse',
    name: 'Geography & Science',
    description: 'Monsoons, tectonics, Indian rivers, space missions & ecology.',
    sortOrder: 4,
  },
  {
    id: 'sub_bank_quant',
    examId: 'banking_exams',
    name: 'Quantitative Aptitude',
    description: 'Arithmetic, percentages, compound interest, speed-time & probability.',
    sortOrder: 1,
  },
  {
    id: 'sub_bank_reasoning',
    examId: 'banking_exams',
    name: 'Logical Reasoning',
    description: 'Number series, syllogisms, seating puzzles & analytical deduction.',
    sortOrder: 2,
  },
  {
    id: 'sub_bank_awareness',
    examId: 'banking_exams',
    name: 'Banking & Financial Awareness',
    description: 'RBI instruments, NPCI/UPI, Basel norms, financial regulators & markets.',
    sortOrder: 3,
  },
];

export const SEED_TESTS: Omit<MockTest, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: '',
    title: 'UPSC GS Paper I — Full-Length Mock 01',
    description:
      'Balanced multi-topic General Studies test with authentic +2 / -0.66 negative marking across Polity, Economy, History, and Science.',
    testType: 'full',
    sectionLabel: 'GS Paper I',
    durationMinutes: 12,
    positiveMarks: 2,
    negativeMarks: 0.66,
    questionCount: 6,
    isFreeSample: true,
    isPublished: true,
    benchmarkAvgScore: 6.4,
    benchmarkTopperScore: 10.68,
  },
  {
    id: 'upsc_sec_polity_econ',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_polity',
    title: 'Polity & Economy Integrated Sectional Test',
    description:
      'High-yield sectional drill blending constitutional bodies, Money Bills, RBI repo mechanics, and macroeconomic indicators.',
    testType: 'sectional',
    sectionLabel: 'Polity + Economy',
    durationMinutes: 8,
    positiveMarks: 2,
    negativeMarks: 0.66,
    questionCount: 3,
    isFreeSample: false,
    isPublished: true,
    benchmarkAvgScore: 3.3,
    benchmarkTopperScore: 6,
  },
  {
    id: 'upsc_sub_history_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_history',
    title: 'Heritage Architecture & Constitutional Milestones',
    description:
      'Subject-wise mastery quiz covering temple architecture, stepwells, ancient universities, and constituent assembly milestones.',
    testType: 'subject',
    sectionLabel: 'Modern History & Culture',
    durationMinutes: 8,
    positiveMarks: 2,
    negativeMarks: 0.66,
    questionCount: 3,
    isFreeSample: false,
    isPublished: true,
    benchmarkAvgScore: 3.5,
    benchmarkTopperScore: 6,
  },
  {
    id: 'bank_po_full_01',
    examId: 'banking_exams',
    subjectId: '',
    title: 'IBPS & SBI PO Prelims — Free Sample Mock 01',
    description:
      'Speed-focused Banking Prelims simulation covering Quantitative Aptitude, Logical Reasoning, and Banking Awareness with -0.25 negative marking.',
    testType: 'full',
    sectionLabel: 'Prelims Full Mock',
    durationMinutes: 10,
    positiveMarks: 1,
    negativeMarks: 0.25,
    questionCount: 5,
    isFreeSample: true,
    isPublished: true,
    benchmarkAvgScore: 2.75,
    benchmarkTopperScore: 4.75,
  },
  {
    id: 'bank_sub_quant_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_quant',
    title: 'Quantitative Aptitude Speed Booster',
    description:
      'Targeted arithmetic and probability drills engineered for sub-45-second solving in SBI & IBPS PO Prelims.',
    testType: 'subject',
    sectionLabel: 'Quantitative Aptitude',
    durationMinutes: 6,
    positiveMarks: 1,
    negativeMarks: 0.25,
    questionCount: 3,
    isFreeSample: false,
    isPublished: true,
    benchmarkAvgScore: 1.75,
    benchmarkTopperScore: 3,
  },
];

export interface SeedQuestionItem {
  id: string;
  testId: string;
  examId: string;
  subjectId: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  isFreeSample: boolean;
}

export const SEED_QUESTIONS: SeedQuestionItem[] = [
  // ---- UPSC GS Paper I Full-Length Mock 01 (6 questions, FREE SAMPLE) ----
  {
    id: 'q_upsc_f1_1',
    testId: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_polity',
    topic: 'Polity',
    prompt:
      'Under Article 110 of the Indian Constitution, whose decision is final on whether a Bill is a Money Bill?',
    options: [
      'The President of India',
      'The Speaker of the Lok Sabha',
      'The Chairman of the Rajya Sabha',
      'The Attorney General of India',
    ],
    correctIndex: 1,
    explanation:
      'Article 110(3) explicitly stipulates that if any question arises whether a Bill is a Money Bill or not, the decision of the Speaker of the House of the People (Lok Sabha) shall be final.',
    isFreeSample: true,
  },
  {
    id: 'q_upsc_f1_2',
    testId: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_economy',
    topic: 'Economy',
    prompt:
      'When the Reserve Bank of India raises the Repo Rate to curb inflation, what is the most immediate expected effect in the banking system?',
    options: [
      'Short-term borrowing becomes costlier for commercial banks, moderating credit growth',
      'Commercial banks are forced to lower home loan interest rates immediately',
      'Fiscal deficit automatically drops to zero within one quarter',
      'Foreign exchange reserves are liquidated into domestic currency',
    ],
    correctIndex: 0,
    explanation:
      'A higher Repo Rate increases the cost at which commercial banks borrow overnight funds from the RBI, which transmits to higher lending rates and cools aggregate demand.',
    isFreeSample: true,
  },
  {
    id: 'q_upsc_f1_3',
    testId: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_history',
    topic: 'History',
    prompt:
      'The monolithic Kailasa Temple (Cave 16) at Ellora was excavated top-down from a single basalt rock under which dynasty?',
    options: ['Chola Dynasty', 'Pallava Dynasty', 'Rashtrakuta Dynasty', 'Satavahana Dynasty'],
    correctIndex: 2,
    explanation:
      'Rashtrakuta ruler Krishna I commissioned the Kailasa Temple in the 8th century CE, sculpting a complete temple complex out of a single volcanic cliff.',
    isFreeSample: true,
  },
  {
    id: 'q_upsc_f1_4',
    testId: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_geo',
    topic: 'Science & Space',
    prompt:
      'At which Sun-Earth Lagrange point does ISRO’s Aditya-L1 solar observatory maintain its halo orbit?',
    options: [
      'L1, located between the Earth and the Sun (~1.5 million km away)',
      'L2, directly behind Earth away from the Sun',
      'L4, leading Earth’s orbit by 60 degrees',
      'L5, trailing Earth’s orbit by 60 degrees',
    ],
    correctIndex: 0,
    explanation:
      'Lagrange Point L1 sits about 1.5 million km sunward of Earth, granting Aditya-L1 continuous, eclipse-free observation of the solar photosphere and corona.',
    isFreeSample: true,
  },
  {
    id: 'q_upsc_f1_5',
    testId: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_geo',
    topic: 'Geography',
    prompt:
      'Which peninsular river—often called the Dakshin Ganga—is the longest river flowing entirely within India?',
    options: ['Krishna', 'Godavari', 'Kaveri', 'Narmada'],
    correctIndex: 1,
    explanation:
      'Originating at Trimbakeshwar in Maharashtra’s Western Ghats, the Godavari stretches approximately 1,465 km eastward to the Bay of Bengal.',
    isFreeSample: true,
  },
  {
    id: 'q_upsc_f1_6',
    testId: 'upsc_gs_full_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_polity',
    topic: 'Polity',
    prompt:
      'Which Constitutional Amendment introduced the Tenth Schedule (Anti-Defection Law) to the Constitution of India?',
    options: [
      '42nd Amendment Act, 1976',
      '44th Amendment Act, 1978',
      '52nd Amendment Act, 1985',
      '73rd Amendment Act, 1992',
    ],
    correctIndex: 2,
    explanation:
      'The 52nd Constitutional Amendment Act of 1985 inserted the Tenth Schedule laying down grounds for disqualification of legislators on the basis of defection.',
    isFreeSample: true,
  },

  // ---- UPSC Polity & Economy Sectional Test (3 questions, PASS REQUIRED) ----
  {
    id: 'q_upsc_s1_1',
    testId: 'upsc_sec_polity_econ',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_polity',
    topic: 'Polity',
    prompt:
      'Which writ is issued by a higher court to a public official asking them to perform an official duty they have failed or refused to perform?',
    options: ['Habeas Corpus', 'Mandamus', 'Quo Warranto', 'Certiorari'],
    correctIndex: 1,
    explanation:
      'Mandamus literally means "we command" and directs a public authority to carry out a mandatory statutory or constitutional duty.',
    isFreeSample: false,
  },
  {
    id: 'q_upsc_s1_2',
    testId: 'upsc_sec_polity_econ',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_economy',
    topic: 'Economy',
    prompt:
      'What does the Gini Coefficient measure on a scale from 0 to 1?',
    options: [
      'Sovereign debt-to-GDP sustainability',
      'Statistical dispersion of income or wealth inequality across a population',
      'Ratio of capital expenditure to revenue receipts',
      'Core inflation excluding food and fuel',
    ],
    correctIndex: 1,
    explanation:
      'Derived from the Lorenz curve, a Gini Coefficient of 0 indicates perfect income equality while 1 denotes maximal inequality.',
    isFreeSample: false,
  },
  {
    id: 'q_upsc_s1_3',
    testId: 'upsc_sec_polity_econ',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_economy',
    topic: 'Economy',
    prompt:
      'When secondary-market bond yields climb sharply, what happens to the market price of existing fixed-coupon bonds?',
    options: [
      'Their price increases proportionally',
      'Their price falls',
      'Their price remains anchored at face value',
      'Their fixed coupon rate resets upward automatically',
    ],
    correctIndex: 1,
    explanation:
      'Bond prices move inversely to yields: existing bonds paying lower coupons must trade at a discount when newly issued bonds offer higher yields.',
    isFreeSample: false,
  },

  // ---- UPSC Subject-Wise History Test (3 questions, PASS REQUIRED) ----
  {
    id: 'q_upsc_h1_1',
    testId: 'upsc_sub_history_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_history',
    topic: 'History',
    prompt:
      'Which 9th-century stepwell in Abhaneri, Rajasthan features 3,500 symmetric narrow steps descending 13 stories?',
    options: ['Rani ki Vav', 'Chand Baori', 'Adalaj Stepwell', 'Agrasen ki Baoli'],
    correctIndex: 1,
    explanation:
      'Chand Baori was built around 800 CE by King Chanda of the Nikumbha dynasty to harvest and conserve water in arid Rajasthan.',
    isFreeSample: false,
  },
  {
    id: 'q_upsc_h1_2',
    testId: 'upsc_sub_history_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_history',
    topic: 'History',
    prompt:
      'On which date did the Constituent Assembly formally adopt the Constitution of India?',
    options: ['15 August 1947', '26 January 1949', '26 November 1949', '26 January 1950'],
    correctIndex: 2,
    explanation:
      'The Constitution was adopted on 26 November 1949 (Constitution Day) and entered into full force on 26 January 1950.',
    isFreeSample: false,
  },
  {
    id: 'q_upsc_h1_3',
    testId: 'upsc_sub_history_01',
    examId: 'upsc_cse',
    subjectId: 'sub_upsc_history',
    topic: 'History',
    prompt:
      'Which Chola emperor commissioned the granite Brihadisvara Temple at Thanjavur, completed in 1010 CE?',
    options: ['Rajaraja Chola I', 'Rajendra Chola I', 'Kulottunga I', 'Parantaka I'],
    correctIndex: 0,
    explanation:
      'Rajaraja Chola I built the monumental Brihadisvara Temple, showcasing Dravidian temple architecture at its zenith.',
    isFreeSample: false,
  },

  // ---- Banking PO Prelims Free Sample Mock 01 (5 questions, FREE SAMPLE) ----
  {
    id: 'q_bank_f1_1',
    testId: 'bank_po_full_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_quant',
    topic: 'Quant',
    prompt:
      'A train 180 meters long passes a stationary signal pole in 9 seconds. What is its speed in km/h?',
    options: ['60 km/h', '72 km/h', '80 km/h', '90 km/h'],
    correctIndex: 1,
    explanation:
      'Speed = 180 m / 9 s = 20 m/s. Converting m/s to km/h: 20 × (18/5) = 72 km/h.',
    isFreeSample: true,
  },
  {
    id: 'q_bank_f1_2',
    testId: 'bank_po_full_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_quant',
    topic: 'Quant',
    prompt:
      '₹10,000 is invested at 10% per annum compound interest, compounded annually. What is the maturity amount after 2 years?',
    options: ['₹12,000', '₹12,100', '₹12,200', '₹11,500'],
    correctIndex: 1,
    explanation:
      'Amount = 10,000 × (1.10)² = 10,000 × 1.21 = ₹12,100.',
    isFreeSample: true,
  },
  {
    id: 'q_bank_f1_3',
    testId: 'bank_po_full_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_reasoning',
    topic: 'Reasoning',
    prompt:
      'Find the next term in the number series: 3, 7, 15, 31, 63, ...',
    options: ['95', '125', '127', '128'],
    correctIndex: 2,
    explanation:
      'Each term doubles the previous value and adds 1 (2n + 1): 63 × 2 + 1 = 127.',
    isFreeSample: true,
  },
  {
    id: 'q_bank_f1_4',
    testId: 'bank_po_full_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_awareness',
    topic: 'Banking Awareness',
    prompt:
      'Which umbrella organization operates India’s Unified Payments Interface (UPI) and RuPay networks?',
    options: [
      'Securities and Exchange Board of India (SEBI)',
      'National Payments Corporation of India (NPCI)',
      'Small Industries Development Bank of India (SIDBI)',
      'Export Credit Guarantee Corporation (ECGC)',
    ],
    correctIndex: 1,
    explanation:
      'NPCI was set up under the guidance of RBI and IBA to operate retail payment and settlement infrastructure including UPI, IMPS, and RuPay.',
    isFreeSample: true,
  },
  {
    id: 'q_bank_f1_5',
    testId: 'bank_po_full_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_reasoning',
    topic: 'Reasoning',
    prompt:
      'If all Clerks are Officers and some Officers are Managers, which conclusion definitely follows?',
    options: [
      'All Managers are Clerks',
      'Some Clerks are definitely Managers',
      'Some Officers are Clerks',
      'No Manager is a Clerk',
    ],
    correctIndex: 2,
    explanation:
      'Since every Clerk belongs to the set of Officers, it logically follows that at least some Officers are Clerks; no definite overlap between Managers and Clerks is guaranteed.',
    isFreeSample: true,
  },

  // ---- Banking Quant Subject-Wise Test (3 questions, PASS REQUIRED) ----
  {
    id: 'q_bank_q1_1',
    testId: 'bank_sub_quant_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_quant',
    topic: 'Quant',
    prompt:
      'Pipe A fills a cistern in 6 hours and Pipe B fills it in 12 hours. Opened together, how long do they take to fill the empty cistern?',
    options: ['3 hours', '4 hours', '4.5 hours', '5 hours'],
    correctIndex: 1,
    explanation:
      'Combined rate = 1/6 + 1/12 = 3/12 = 1/4 of the cistern per hour, so both pipes fill it in 4 hours.',
    isFreeSample: false,
  },
  {
    id: 'q_bank_q1_2',
    testId: 'bank_sub_quant_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_quant',
    topic: 'Quant',
    prompt:
      'Two fair six-sided dice are rolled together. What is the probability that their sum equals 7?',
    options: ['1/12', '1/9', '1/6', '5/36'],
    correctIndex: 2,
    explanation:
      'Exactly 6 out of 36 equally likely outcomes sum to 7: (1,6), (2,5), (3,4), (4,3), (5,2), (6,1), giving 6/36 = 1/6.',
    isFreeSample: false,
  },
  {
    id: 'q_bank_q1_3',
    testId: 'bank_sub_quant_01',
    examId: 'banking_exams',
    subjectId: 'sub_bank_quant',
    topic: 'Quant',
    prompt:
      'A merchant marks an item 25% above cost price and offers a 20% discount on the marked price. What is the net profit or loss percentage?',
    options: ['5% profit', '5% loss', '0% (No profit, no loss)', '2.5% profit'],
    correctIndex: 2,
    explanation:
      'Let CP = 100. Marked Price = 125. After a 20% discount: 125 × 0.80 = 100, resulting in 0% net profit or loss.',
    isFreeSample: false,
  },
];
