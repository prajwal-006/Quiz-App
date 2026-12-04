import type { QuestionDifficulty, QuizCategory, QuizDifficulty } from '../types/quiz';

export interface StarterQuestionSeed {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: QuestionDifficulty;
}

export interface StarterQuizSeed {
  id: string;
  title: string;
  description: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  durationMinutes: number;
  coverKey: string;
  questions: StarterQuestionSeed[];
}

export const STARTER_QUIZZES: StarterQuizSeed[] = [
  {
    id: 'indian_history_heritage',
    title: 'Indian Architecture & Historical Milestones',
    description:
      'Trace dynasties, stepwells, rock-cut temples, and defining constitutional turning points across the Indian subcontinent.',
    category: 'History',
    difficulty: 'Intermediate',
    durationMinutes: 6,
    coverKey: 'indian_history',
    questions: [
      {
        id: 'ih_q1',
        prompt: 'Which 9th-century stepwell in Rajasthan is renowned for its 3,500 symmetric narrow steps descending 13 stories?',
        options: ['Rani ki Vav', 'Chand Baori', 'Agrasen ki Baoli', 'Adalaj Stepwell'],
        correctIndex: 1,
        explanation:
          'Chand Baori in Abhaneri, Rajasthan was commissioned by King Chanda of the Nikumbha dynasty around 800 CE and is among the deepest stepwells in India.',
        difficulty: 'Easy',
      },
      {
        id: 'ih_q2',
        prompt: 'The monolithic Kailasa Temple (Cave 16) at Ellora was carved top-down from a single basalt rock under which dynasty?',
        options: ['Chola Dynasty', 'Pallava Dynasty', 'Rashtrakuta Dynasty', 'Chalukya Dynasty'],
        correctIndex: 2,
        explanation:
          'Rashtrakuta ruler Krishna I commissioned the Kailasa Temple in the 8th century CE, excavating roughly 200,000 tonnes of volcanic rock.',
        difficulty: 'Medium',
      },
      {
        id: 'ih_q3',
        prompt: 'Which ancient Indian university flourished in Bihar from the 5th to 12th century CE and attracted scholars like Xuanzang?',
        options: ['Takshashila', 'Nalanda Mahavihara', 'Vikramashila', 'Vallabhi'],
        correctIndex: 1,
        explanation:
          'Nalanda Mahavihara, founded under the Gupta rulers, housed thousands of residential scholars and an extraordinary library complex called Dharmaganja.',
        difficulty: 'Easy',
      },
      {
        id: 'ih_q4',
        prompt: 'In which year did the Constituent Assembly of India formally adopt the Constitution of India?',
        options: ['15 August 1947', '26 January 1949', '26 November 1949', '26 January 1950'],
        correctIndex: 2,
        explanation:
          'The Constitution was adopted on 26 November 1949 (now celebrated as Constitution Day) and came into full effect on 26 January 1950.',
        difficulty: 'Medium',
      },
      {
        id: 'ih_q5',
        prompt: 'Which Chola ruler constructed the Brihadisvara Temple at Thanjavur, completed in 1010 CE?',
        options: ['Rajaraja Chola I', 'Rajendra Chola I', 'Kulottunga I', 'Aditya Chola'],
        correctIndex: 0,
        explanation:
          'Rajaraja Chola I built the granite Brihadisvara Temple, whose vimana tower rises over 60 meters and remains a UNESCO World Heritage landmark.',
        difficulty: 'Easy',
      },
    ],
  },
  {
    id: 'science_space_frontiers',
    title: 'Astrophysics & Modern Space Exploration',
    description:
      'Test your grasp of orbital mechanics, ISRO lunar missions, exoplanet detection, and fundamental physics.',
    category: 'Science',
    difficulty: 'Intermediate',
    durationMinutes: 6,
    coverKey: 'science_space',
    questions: [
      {
        id: 'ss_q1',
        prompt: 'What was the name of the lunar rover deployed by India’s Chandrayaan-3 Vikram lander near the lunar south pole in 2023?',
        options: ['Dhruv', 'Pragyan', 'Aditya', 'Gaganyaan'],
        correctIndex: 1,
        explanation:
          'Pragyan ("wisdom" in Sanskrit) was the six-wheeled solar-powered rover that analyzed lunar surface elements including sulfur near Shiv Shakti Point.',
        difficulty: 'Easy',
      },
      {
        id: 'ss_q2',
        prompt: 'At which Sun-Earth Lagrange point does ISRO’s Aditya-L1 solar observatory maintain a halo orbit?',
        options: ['L1, between the Earth and the Sun', 'L2, behind Earth away from the Sun', 'L4, leading Earth by 60 degrees', 'L5, trailing Earth by 60 degrees'],
        correctIndex: 0,
        explanation:
          'Lagrange Point L1 sits roughly 1.5 million km from Earth toward the Sun, offering an uninterrupted view of the solar corona without eclipses.',
        difficulty: 'Easy',
      },
      {
        id: 'ss_q3',
        prompt: 'According to Kepler’s Third Law of planetary motion, the square of a planet’s orbital period is proportional to what?',
        options: [
          'The square of its orbital velocity',
          'The cube of the semi-major axis of its orbit',
          'The inverse square of its mass',
          'The square root of its eccentricity',
        ],
        correctIndex: 1,
        explanation:
          'Kepler’s Third Law states T² ∝ a³, linking orbital duration directly to the cube of the average distance from the host star.',
        difficulty: 'Medium',
      },
      {
        id: 'ss_q4',
        prompt: 'Which method has discovered the largest share of confirmed exoplanets by measuring periodic dips in starlight?',
        options: ['Gravitational microlensing', 'Direct imaging', 'Transit photometry', 'Astrometry'],
        correctIndex: 2,
        explanation:
          'Transit photometry (used by Kepler and TESS) detects tiny, regular brightness drops when a planet crosses in front of its parent star.',
        difficulty: 'Medium',
      },
      {
        id: 'ss_q5',
        prompt: 'What phenomenon causes light from distant receding galaxies to shift toward longer wavelengths?',
        options: ['Compton scattering', 'Cosmological redshift', 'Cherenkov radiation', 'Gravitational lensing'],
        correctIndex: 1,
        explanation:
          'As space itself expands, wavelengths of traveling photons stretch toward the red end of the spectrum—key evidence for an expanding universe.',
        difficulty: 'Easy',
      },
    ],
  },
  {
    id: 'economics_monetary_systems',
    title: 'Macroeconomics, Markets & Monetary Policy',
    description:
      'Sharpen your understanding of central banking, inflation dynamics, fiscal instruments, and Indian financial markets.',
    category: 'Economics',
    difficulty: 'Intermediate',
    durationMinutes: 6,
    coverKey: 'economics_finance',
    questions: [
      {
        id: 'ef_q1',
        prompt: 'What is the "Repo Rate" set by the Reserve Bank of India (RBI)?',
        options: [
          'The interest rate commercial banks pay depositors on savings accounts',
          'The rate at which the RBI lends short-term funds to commercial banks against government securities',
          'The minimum percentage of deposits banks must hold as gold reserves',
          'The corporate tax rate levied on listed financial institutions',
        ],
        correctIndex: 1,
        explanation:
          'The Repo (Repurchase) Rate is the RBI’s primary policy rate for injecting short-term liquidity and signaling interest rate direction across the economy.',
        difficulty: 'Easy',
      },
      {
        id: 'ef_q2',
        prompt: 'Which economic measure quantifies income inequality on a scale from 0 (perfect equality) to 1 (maximum inequality)?',
        options: ['Herfindahl Index', 'Gini Coefficient', 'Consumer Price Index', 'Sharpe Ratio'],
        correctIndex: 1,
        explanation:
          'Derived from the Lorenz curve, the Gini Coefficient measures statistical dispersion of income or wealth across a population.',
        difficulty: 'Easy',
      },
      {
        id: 'ef_q3',
        prompt: 'What term describes an economic environment combining stagnant growth, high unemployment, and persistent inflation?',
        options: ['Deflation', 'Hyperinflation', 'Stagflation', 'Disinflation'],
        correctIndex: 2,
        explanation:
          'Stagflation creates a classic policy dilemma because raising rates fights inflation while risking deeper economic slowdown.',
        difficulty: 'Easy',
      },
      {
        id: 'ef_q4',
        prompt: 'When bond yields rise sharply in the secondary market, what happens to the market price of existing fixed-rate bonds?',
        options: ['Their price rises proportionally', 'Their price falls', 'Their price remains fixed at par value', 'Their coupon rate increases automatically'],
        correctIndex: 1,
        explanation:
          'Bond prices and yields move inversely: when newer bonds offer higher yields, existing lower-coupon bonds must trade at a discount to stay competitive.',
        difficulty: 'Medium',
      },
      {
        id: 'ef_q5',
        prompt: 'Which institution developed and operates India’s Unified Payments Interface (UPI)?',
        options: [
          'Securities and Exchange Board of India (SEBI)',
          'National Payments Corporation of India (NPCI)',
          'Ministry of Corporate Affairs',
          'State Bank of India',
        ],
        correctIndex: 1,
        explanation:
          'NPCI, an umbrella initiative of the RBI and Indian Banks’ Association, launched UPI in 2016 to power instant inter-bank mobile payments.',
        difficulty: 'Easy',
      },
    ],
  },
  {
    id: 'web_systems_engineering',
    title: 'Web Engineering & Distributed Systems',
    description:
      'Evaluate core concepts in HTTP architecture, TypeScript, database indexing, browser rendering, and API security.',
    category: 'Engineering',
    difficulty: 'Advanced',
    durationMinutes: 7,
    coverKey: 'web_engineering',
    questions: [
      {
        id: 'we_q1',
        prompt: 'Which HTTP status code indicates that a client request succeeded and resulted in a brand-new resource being created?',
        options: ['200 OK', '201 Created', '204 No Content', '304 Not Modified'],
        correctIndex: 1,
        explanation:
          'HTTP 201 Created confirms that the request fulfilled and created one or more new resources, often accompanied by a Location header.',
        difficulty: 'Easy',
      },
      {
        id: 'we_q2',
        prompt: 'In relational databases, why does a B-Tree index dramatically speed up range queries like WHERE price BETWEEN 100 AND 200?',
        options: [
          'It compresses every row into a single hash bucket',
          'It keeps keys sorted in a balanced tree with linked leaf nodes for sequential scans',
          'It disables ACID transactions during reads',
          'It stores all table columns inside browser localStorage',
        ],
        correctIndex: 1,
        explanation:
          'Balanced B-Trees provide O(log n) lookup to the start of a range and fast sequential traversal across ordered leaf pages.',
        difficulty: 'Medium',
      },
      {
        id: 'we_q3',
        prompt: 'In the JavaScript event loop, which queue is drained completely before the next macrotask (such as setTimeout) runs?',
        options: ['The Web Worker pool', 'The Microtask queue (Promise callbacks)', 'The requestAnimationFrame queue', 'The IndexedDB cursor queue'],
        correctIndex: 1,
        explanation:
          'Resolved Promise `.then()` handlers and `queueMicrotask` callbacks execute in the microtask checkpoint immediately after the current call stack clears.',
        difficulty: 'Medium',
      },
      {
        id: 'we_q4',
        prompt: 'Which CSS properties can a browser animate solely on the GPU compositor thread without triggering layout recalculation?',
        options: ['width and margin-left', 'top and height', 'transform and opacity', 'padding and border-width'],
        correctIndex: 2,
        explanation:
          'Animating `transform` and `opacity` skips layout and paint phases, maintaining smooth 60fps+ interactions.',
        difficulty: 'Easy',
      },
      {
        id: 'we_q5',
        prompt: 'What is the primary purpose of parameterized SQL queries (prepared statements)?',
        options: [
          'To automatically shard data across regions',
          'To separate query structure from untrusted user data, preventing SQL injection',
          'To convert JSON documents into CSV files',
          'To bypass authentication checks for read queries',
        ],
        correctIndex: 1,
        explanation:
          'Prepared statements bind user input strictly as data values rather than executable SQL syntax, neutralizing SQL injection attacks.',
        difficulty: 'Easy',
      },
    ],
  },
  {
    id: 'world_geography_climate',
    title: 'World Geography, Rivers & Climate Systems',
    description:
      'Explore mountain passes, oceanic currents, monsoon mechanics, and geopolitical landmarks across all continents.',
    category: 'Geography',
    difficulty: 'Beginner',
    durationMinutes: 5,
    coverKey: 'motif_geo',
    questions: [
      {
        id: 'wg_q1',
        prompt: 'Which mountain range separates the Indo-Gangetic Plain from the Tibetan Plateau?',
        options: ['The Western Ghats', 'The Himalayas', 'The Aravalli Range', 'The Vindhya Range'],
        correctIndex: 1,
        explanation:
          'Formed by the collision of the Indian and Eurasian tectonic plates, the Himalayas act as both a geological wall and a crucial climate barrier.',
        difficulty: 'Easy',
      },
      {
        id: 'wg_q2',
        prompt: 'Which strait connects the Indian Ocean to the South China Sea and is one of the busiest shipping lanes on Earth?',
        options: ['Strait of Gibraltar', 'Strait of Hormuz', 'Strait of Malacca', 'Bering Strait'],
        correctIndex: 2,
        explanation:
          'Running between the Malay Peninsula and the Indonesian island of Sumatra, the Strait of Malacca carries a massive share of global maritime trade.',
        difficulty: 'Easy',
      },
      {
        id: 'wg_q3',
        prompt: 'What causes the Coriolis effect that deflects trade winds and shapes cyclonic rotation?',
        options: [
          'Earth’s axial tilt relative to the Sun',
          'Earth’s rotation on its axis',
          'Gravitational pull of the Moon alone',
          'Underwater volcanic ridges',
        ],
        correctIndex: 1,
        explanation:
          'Because Earth rotates faster at the equator than near the poles, moving air masses deflect right in the Northern Hemisphere and left in the Southern.',
        difficulty: 'Medium',
      },
      {
        id: 'wg_q4',
        prompt: 'Which river is the longest entirely within India’s borders and originates in the Western Ghats near Nashik?',
        options: ['Brahmaputra', 'Indus', 'Godavari', 'Sutlej'],
        correctIndex: 2,
        explanation:
          'Known as the Dakshin Ganga, the Godavari flows roughly 1,465 km eastward across peninsular India into the Bay of Bengal.',
        difficulty: 'Medium',
      },
      {
        id: 'wg_q5',
        prompt: 'The "Ring of Fire", responsible for over 75% of the world’s active volcanoes, borders which ocean?',
        options: ['Atlantic Ocean', 'Indian Ocean', 'Pacific Ocean', 'Arctic Ocean'],
        correctIndex: 2,
        explanation:
          'Subduction zones along the edges of the Pacific Plate generate intense seismic and volcanic activity encircling the Pacific basin.',
        difficulty: 'Easy',
      },
    ],
  },
  {
    id: 'logic_quantitative_aptitude',
    title: 'Quantitative Logic & Analytical Puzzles',
    description:
      'Practice crisp probability, number theory, compound growth, and deductive reasoning problems seen in competitive exams.',
    category: 'Aptitude',
    difficulty: 'Intermediate',
    durationMinutes: 6,
    coverKey: 'motif_logic',
    questions: [
      {
        id: 'lq_q1',
        prompt: 'A train 180 meters long passes a stationary pole in 9 seconds. What is its speed in km/h?',
        options: ['60 km/h', '72 km/h', '80 km/h', '90 km/h'],
        correctIndex: 1,
        explanation:
          'Speed = 180 m / 9 s = 20 m/s. Multiplying by 18/5 converts m/s to km/h: 20 × 3.6 = 72 km/h.',
        difficulty: 'Easy',
      },
      {
        id: 'lq_q2',
        prompt: 'If you roll two fair six-sided dice simultaneously, what is the probability that their sum equals 7?',
        options: ['1/12', '1/9', '1/6', '5/36'],
        correctIndex: 2,
        explanation:
          'Out of 36 equally likely pairs, 6 pairs sum to 7: (1,6), (2,5), (3,4), (4,3), (5,2), and (6,1). 6/36 simplifies to 1/6.',
        difficulty: 'Easy',
      },
      {
        id: 'lq_q3',
        prompt: 'A sum of ₹10,000 is invested at 10% annual compound interest, compounded yearly. What is the amount after 2 years?',
        options: ['₹12,000', '₹12,100', '₹12,200', '₹11,500'],
        correctIndex: 1,
        explanation:
          'Year 1 grows to ₹11,000; Year 2 earns 10% on ₹11,000 (+₹1,100), yielding ₹12,100.',
        difficulty: 'Easy',
      },
      {
        id: 'lq_q4',
        prompt: 'What is the next number in the sequence: 3, 7, 15, 31, 63, ...?',
        options: ['95', '125', '127', '128'],
        correctIndex: 2,
        explanation:
          'Each term follows the rule 2n + 1 (or 2^k − 1): 63 × 2 + 1 = 127.',
        difficulty: 'Easy',
      },
      {
        id: 'lq_q5',
        prompt: 'Pipe A fills a tank in 6 hours and Pipe B fills it in 12 hours. Working together, how long will they take to fill the empty tank?',
        options: ['3 hours', '4 hours', '4.5 hours', '5 hours'],
        correctIndex: 1,
        explanation:
          'Combined rate = 1/6 + 1/12 = 3/12 = 1/4 of the tank per hour, so both pipes fill it in 4 hours.',
        difficulty: 'Medium',
      },
    ],
  },
];
