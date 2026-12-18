import { useState, useRef, useEffect } from "react";
import { Bot, X, Send, Sparkles, User, ArrowRight, RotateCcw, FileText, ExternalLink } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { scrollToId } from "@/hooks/use-lenis";
import { profile, asset, stats, achievements, leetcode, githubStats } from "@/lib/data";

type LiveMetrics = {
  cloudBadges: number;
  arcadePoints: number;
  leaguePosition: number;
  totalCertificates: number;
  leetcodeSolved: number;
  leetcodeEasy: number;
  leetcodeMedium: number;
  leetcodeHard: number;
  contestRating: number | null;
  contestRatingPrivate: number | null;
  githubRepos: number;
  githubContributions: number;
};

const DEFAULT_LIVE_METRICS: LiveMetrics = {
  cloudBadges: stats.find((s) => s.label === "Cloud Badges")?.value ?? 198,
  arcadePoints: achievements.find((a) => a.label === "Arcade Points")?.value ?? 53995,
  leaguePosition: achievements.find((a) => a.label === "Diamond League Rank")?.value ?? 18,
  totalCertificates: stats.find((s) => s.label === "Certificates")?.value ?? 56,
  leetcodeSolved: leetcode.find((l) => l.label === "Problems Solved")?.value ?? 405,
  leetcodeEasy: 109,
  leetcodeMedium: 218,
  leetcodeHard: leetcode.find((l) => l.label === "Hard Solved")?.value ?? 78,
  contestRating: null,
  contestRatingPrivate: 1460,
  githubRepos: githubStats.find((g) => g.label === "Public Repos")?.value ?? 14,
  githubContributions: githubStats.find((g) => g.label === "Contributions")?.value ?? 120,
};

type Message = {
  id: string;
  sender: "user" | "ai";
  text: string;
  action?: {
    label: string;
    href?: string;
    type?: "scroll" | "resume" | "external";
  };
};

type AskSumitAIProps = {
  onOpenResume?: () => void;
};

const SUGGESTIONS = [
  "What is Sumit's RAG system (GyanVerse)?",
  "Tell me about his FlyRank ML Internship",
  "Google Cloud Diamond League rank?",
  "What is Emotion Reader (BeyondWord)?",
  "RailSaarthi & SIH 2026 hackathon?",
  "View / Download his Resume",
  "How can I contact or hire Sumit?",
];

type KnowledgeEntry = {
  keywords: string[];
  answer: string;
  action?: {
    label: string;
    href?: string;
    type?: "scroll" | "resume" | "external";
  };
};

const matchesKeyword = (cleanText: string, kw: string): boolean => {
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`, "i").test(cleanText);
};

const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  // 1. GyanVerse RAG
  {
    keywords: ["rag", "gyanverse", "sentence transformer", "faiss", "chromadb", "vector", "capstone", "final year", "qna"],
    answer:
      "**GyanVerse AI** is Sumit's final-year capstone project — an end-to-end Retrieval-Augmented Generation (RAG) educational QnA assistant built in a 3-member team under faculty guidance. It indexes course PDFs and lecture notes using Sentence Transformers with FAISS/ChromaDB vector stores and generates context-grounded answers through a Streamlit UI.",
    action: { label: "View GyanVerse Case Study", href: "#projects", type: "scroll" },
  },
  // 2. FlyRank AI Internship
  {
    keywords: ["flyrank", "internship", "ranking", "p@50", "precision@50", "contract", "huggingface", "work experience", "lora", "rlhf"],
    answer:
      "Sumit completed the **Machine Learning Engineering Internship at FlyRank AI** (July 1 – December 1, 2026), qualifying in both **Machine Learning** and **AI Fluency** tracks with **36 completed practical assignments**, **2 accepted capstones**, and **20 verified Anthropic Academy courses** (including recommendation letter and completion certificates on file). He built content-opportunity scoring models evaluated against **Precision@50** and reproducible HuggingFace data contracts.",
    action: { label: "View FlyRank Project Details", href: "#projects", type: "scroll" },
  },
  // 3. Emotion Reader (BeyondWord)
  {
    keywords: ["emotion", "reader", "beyondword", "sentiment", "pytorch", "transformers", "fastapi"],
    answer:
      "**BeyondWord (Emotion Reader)** is a PyTorch transformer emotion & sentiment recognition system served through an async FastAPI backend with a React frontend on Vercel. It classifies text across **8 discrete emotion classes** with calibrated probability distributions and confidence scoring.",
    action: { label: "Explore BeyondWord Project", href: "#projects", type: "scroll" },
  },
  // 4. RailSaarthi SIH
  {
    keywords: ["railsaarthi", "rail", "train", "eta", "smart india hackathon", "sih", "garuda", "sih26028", "railways"],
    answer:
      "**RailSaarthi** is an AI-powered Train ETA Prediction & Control-Room Platform built for Smart India Hackathon 2026 (Team Garuda X, SIH26028, Ministry of Railways). Sumit designed the multi-factor ETA prediction engine, delay root-cause classifier, and connecting-train miss-risk analyzer using Python and Scikit-learn.",
    action: { label: "View RailSaarthi Details", href: "#projects", type: "scroll" },
  },
  // 5. Google Cloud Arcade & Badges
  {
    keywords: ["arcade", "cloud", "badge", "diamond", "rank", "streak", "points", "gcp", "vertex", "bigquery", "google journey"],
    answer:
      "Sumit stands in the **Diamond League (Position #18)** with a **12-day streak** on Google Cloud Skills Boost (December 2026 snapshot; streak/league rank verified November 2026), having earned **198 skill badges** and **53,995 points**, plus **882 lessons, 368 labs, 301 checks, 171 courses, 33 games, and 9 learning paths** (private dashboard verified Dec 18, 2026). He also holds a Google Developer Program Premium membership.",
    action: { label: "Explore Google Developer Journey", href: "#google-journey", type: "scroll" },
  },
  // 6. Student Performance / NextGrade
  {
    keywords: ["student", "record", "intelligence", "nextgrade", "analytics", "academic performance", "dropout"],
    answer:
      "**Student Performance Prediction (NextGrade)** is an end-to-end ML platform deployed at nextgrade.netlify.app. Analyzing 1,200 student records with 15+ features, Sumit compared Linear Regression, Random Forest, and Gradient Boosting (achieving **R² = 0.85** and 5-fold CV R² = 0.83), served via a Flask REST API with Chart.js radar charts.",
    action: { label: "Inspect NextGrade System", href: "#projects", type: "scroll" },
  },
  // 7. Airline Delay Prediction
  {
    keywords: ["airline", "flight", "delay", "prediction", "regression", "roc-auc", "aviation", "classification"],
    answer:
      "Sumit developed the **Airline Delay Prediction** pipeline on a 124K-row imbalanced flight dataset (34.4% delayed). He benchmarked Logistic Regression, Decision Trees, and Random Forest using F1-score and ROC-AUC, with Random Forest achieving **ROC-AUC 0.70 (validation) / 0.67 (holdout)** using departure-hour feature engineering.",
    action: { label: "Explore Flight Delay Model", href: "#projects", type: "scroll" },
  },
  // 8. KarigarSetu / Hackathons
  {
    keywords: ["karigarsetu", "artisan", "ledger", "viveka", "techfest", "hackathon", "codevengers", "top 10"],
    answer:
      "**KarigarSetu — The Artisan's Ledger** earned a **Top 10 finish** at VIVEKA: The Intelligence 5.0 (Techfest 2k26). Developed with Team CodeVengers, it connects Chikankari artisans of Lucknow directly with buyers, featuring transparent pricing and digital authenticity verification.",
    action: { label: "View Hackathons & Awards", href: "#about", type: "scroll" },
  },
  // 9. Research Paper & Computer Vision
  {
    keywords: ["research", "paper", "proctoring", "exam", "vision", "cv", "publication", "anamika", "academic integrity"],
    answer:
      "Sumit co-authored an **AI-Based Exam Proctoring System** research paper under the faculty supervision of Mrs. Anamika Sharma (SRMU), researching machine learning and computer vision algorithms for automated, scalable academic-integrity monitoring.",
    action: { label: "Review Research Case Study", href: "#projects", type: "scroll" },
  },
  // 10. Core Skills & Tech Stack
  {
    keywords: ["skills", "python", "scikit-learn", "pandas", "ml", "machine learning", "technologies", "tech stack", "languages", "numpy", "sql", "tools", "pytorch"],
    answer:
      "Sumit's primary stack includes:\n• **Languages**: Python (93% - Advanced), Java (76%), SQL / MySQL (82%)\n• **Machine & Deep Learning**: Scikit-learn (88%), PyTorch, Transformers, Ranking Models, Gradient Boosting\n• **GenAI & RAG**: Sentence Transformers, FAISS, ChromaDB, GPT-4o-mini, Prompt Engineering\n• **Data & Tools**: Pandas (90%), NumPy (88%), Matplotlib, Streamlit, FastAPI, Flask, Git",
    action: { label: "Explore Interactive Skill Galaxy", href: "#skills", type: "scroll" },
  },
  // 11. Certifications
  {
    keywords: ["certificate", "certification", "credential", "google data analytics", "coursera", "nptel", "ibm", "anthropic", "deloitte", "tata"],
    answer:
      "Sumit's **Certification Vault catalogs 56 verified credentials across courses, specializations, internship certificates, and industry job simulations** (with official Coursera, IBM Skills Network, FlyRank.ai, and NPTEL verified records, and all completion documentation on file):\n• **FlyRank.ai**: 5 verified ML & AI Fluency internship completion documents, recommendation letter, evaluation & progress ledger\n• **Google**: 5 verified Coursera course certificates including Google Advanced Data Analytics Capstone (100%), Foundations of Data Science, The Power of Statistics, and Data Storytelling\n• **Anthropic**: 20 Claude & Model Context Protocol (MCP) course completion certificates\n• **IBM**: 12 AI Analyst, Generative AI & Data Science credentials\n• **Microsoft / Coursera**: Azure ML Studio pipelines & Foundations of AI\n• **NPTEL / IIT Roorkee**: Data Analytics with Python (Elite Certificate)\n• **Tata, TCS & Deloitte**: Practical job simulations & GenAI essentials\n*(Note: Google Cloud achievements like Diamond League #18 and 198 skill badges are tracked separately in the Google Developer Journey dashboard).*",
    action: { label: "View Certification Vault", href: "#certificates", type: "scroll" },
  },
  // 12. Education & Academic Marks
  {
    keywords: ["education", "srmu", "gpa", "cgpa", "sgpa", "degree", "b.tech", "college", "university", "school", "kendriya vidyalaya", "army school", "12th", "10th", "binaguri"],
    answer:
      "Sumit's verified academic track record:\n• **B.Tech in CSE (AI & Data Science)**: Shri Ramswaroop Memorial University (SRMU, 2023–2027) — **CGPA 7.98 / 10 (SGPA 8.26 in Sem VI)**\n• **Senior Secondary (CBSE XII, PCM)**: PM SHRI Kendriya Vidyalaya, Aliganj, Lucknow (2022–2023) — **87.4%**\n• **Secondary (CBSE X)**: Army Public School, Binnaguri, West Bengal (2020–2021) — **75.4%**",
    action: { label: "View Education Details", href: "#education", type: "scroll" },
  },
  // 13. LeetCode & Competitive Programming
  {
    keywords: ["leetcode", "coding", "dsa", "algorithms", "problem solving", "rating", "contest"],
    answer:
      "Sumit is an active problem solver on **LeetCode** (@sumit2003dev):\n• **405 Problems Solved**: 109 Easy, 218 Medium, 78 Hard (88.85% acceptance, rank #332,009)\n• **Contest Rating**: 1,460 (2 contests attended; visible in private dashboard until 6 contests)\n• **Languages**: Python (268), Java (103), MySQL (24)\n• **Consistency**: 160 active days, 72-day max streak, 6 badges including **100 Days Badge 2026**.",
    action: { label: "Visit LeetCode Profile", href: profile.leetcode, type: "external" },
  },
  // 14. Resume / CV
  {
    keywords: ["resume", "cv", "download resume", "view resume", "profile document", "pdf"],
    answer:
      "Sumit's verified resume is available for preview right inside this portfolio or as a direct PDF download. It highlights his FlyRank ML internship, GyanVerse RAG capstone, BeyondWord, 198 Google Cloud badges, and technical proficiencies.",
    action: { label: "Open Resume Preview", type: "resume" },
  },
  // 15. Contact & Hiring
  {
    keywords: ["contact", "email", "hire", "phone", "linkedin", "github", "reach", "opportunity", "freelance", "interview"],
    answer:
      "Sumit is actively interviewing for Data Scientist, AI Engineer, and Machine Learning roles (Full-Time / Internships / Remote / Relocation):\n• **Email**: sumit.ku5981@gmail.com\n• **Phone**: +91 8810845474\n• **Location**: Lucknow, Uttar Pradesh, India",
    action: { label: "Go to Contact Form", href: "#contact", type: "scroll" },
  },
  // 16. Community & Memberships
  {
    keywords: ["gdg", "community", "google developer group", "developer program", "membership", "lucknow", "g.dev", "builder hub", "developer profile"],
    answer:
      "Sumit is a community member of **Google Developer Group (GDG) Lucknow** and holds a **Google Developer Program premium tier membership** (view profile at https://g.dev/sumit2003dev), connecting with fellow developers across Uttar Pradesh.",
    action: { label: "View Google Dev Profile", href: profile.googleDev, type: "external" },
  },
];

function FormattedText({ text, isUser = false }: { text: string; isUser?: boolean }) {
  const lines = text.split("\n");

  return (
    <div className="space-y-1.5 break-words">
      {lines.map((line, lineIdx) => {
        if (!line.trim()) {
          return <div key={lineIdx} className="h-1" />;
        }
        const isBullet = line.startsWith("• ") || line.startsWith("- ");
        const parts = line.split(/(\*\*.*?\*\*|\*.*?\*)/g);
        return (
          <p key={lineIdx} className={isBullet ? "pl-3.5 -indent-2 leading-relaxed" : "leading-relaxed"}>
            {parts.map((part, partIdx) => {
              if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
                const boldContent = part.slice(2, -2);
                return (
                  <strong
                    key={partIdx}
                    className={isUser ? "font-bold text-[#140a02]" : "font-semibold text-white"}
                  >
                    {boldContent}
                  </strong>
                );
              }
              if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
                const italicContent = part.slice(1, -1);
                return (
                  <em
                    key={partIdx}
                    className={isUser ? "italic text-[#140a02]/85" : "italic text-white/90"}
                  >
                    {italicContent}
                  </em>
                );
              }
              return <span key={partIdx}>{part}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function AskSumitAI({ onOpenResume }: AskSumitAIProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "ai",
      text: "Hello! I am Sumit's AI Portfolio Assistant. Ask me about his RAG projects, Machine Learning models, FlyRank AI internship, Google Cloud Arcade Diamond League standing, or skills!",
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const [liveMetrics, setLiveMetrics] = useState<LiveMetrics>(DEFAULT_LIVE_METRICS);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const lastTopicRef = useRef<string | null>(null);
  const fallbackTurnRef = useRef<number>(0);

  // Hydrate latest automated sync metrics when assistant loads
  useEffect(() => {
    let mounted = true;
    const cacheWindow = Math.floor(Date.now() / (1000 * 60 * 15));
    fetch(`${asset("data/sync-status.json")}?v=${cacheWindow}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((manifest) => {
        if (!mounted || !manifest?.derivedStats) return;
        const ds = manifest.derivedStats;
        setLiveMetrics((prev) => ({
          cloudBadges: typeof ds.cloudBadges === "number" && ds.cloudBadges > 0 ? ds.cloudBadges : prev.cloudBadges,
          arcadePoints: typeof ds.arcadePoints === "number" && ds.arcadePoints > 0 ? ds.arcadePoints : prev.arcadePoints,
          leaguePosition: typeof ds.leaguePosition === "number" && ds.leaguePosition > 0 ? ds.leaguePosition : prev.leaguePosition,
          totalCertificates: typeof ds.totalCertificates === "number" && ds.totalCertificates > 0 ? ds.totalCertificates : prev.totalCertificates,
          leetcodeSolved: typeof ds.leetcodeSolved === "number" && ds.leetcodeSolved > 0 ? ds.leetcodeSolved : prev.leetcodeSolved,
          leetcodeEasy: typeof ds.leetcodeEasy === "number" && ds.leetcodeEasy >= 0 ? ds.leetcodeEasy : prev.leetcodeEasy,
          leetcodeMedium: typeof ds.leetcodeMedium === "number" && ds.leetcodeMedium >= 0 ? ds.leetcodeMedium : prev.leetcodeMedium,
          leetcodeHard: typeof ds.leetcodeHard === "number" && ds.leetcodeHard >= 0 ? ds.leetcodeHard : prev.leetcodeHard,
          contestRating: typeof ds.leetcodeContestRatingPublic === "number" ? ds.leetcodeContestRatingPublic : prev.contestRating,
          contestRatingPrivate: typeof ds.leetcodeContestRatingPrivate === "number" ? ds.leetcodeContestRatingPrivate : prev.contestRatingPrivate,
          githubRepos: typeof ds.githubRepos === "number" && ds.githubRepos > 0 ? ds.githubRepos : prev.githubRepos,
          githubContributions: typeof ds.githubContributions === "number" && ds.githubContributions >= 0 ? ds.githubContributions : prev.githubContributions,
        }));
      })
      .catch(() => {
        // Retain centralized fallback metrics silently
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Clear any legacy client API keys from previous visits to guarantee zero key leakage
  useEffect(() => {
    try {
      localStorage.removeItem("sumit_gemini_api_key");
    } catch {
      // Storage access restricted
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const clearChat = () => {
    lastTopicRef.current = null;
    fallbackTurnRef.current = 0;
    setMessages([
      {
        id: "welcome-reset",
        sender: "ai",
        text: "Chat cleared. What else would you like to know about Sumit's background or projects?",
      },
    ]);
  };

  const queryLocalKnowledge = (query: string): { text: string; action?: Message["action"] } => {
    const raw = query.trim().toLowerCase();
    const clean = raw.replace(/[?!.,;:_'"’]/g, " ").replace(/\s+/g, " ").trim();
    const words = clean.split(" ").filter(Boolean);
    const hasPhrase = (phrases: string[]) => phrases.some((p) => clean.includes(p));
    const m = liveMetrics;
    const lcRatingText =
      m.contestRating !== null
        ? `${m.contestRating.toLocaleString()}`
        : m.contestRatingPrivate !== null
        ? `${m.contestRatingPrivate.toLocaleString()} (private dashboard · 2 contests attended)`
        : "Unavailable";

    // 1. Permission / Opening a question ("may i ask you something", "can i ask a question", etc.)
    if (
      hasPhrase([
        "may i ask",
        "can i ask",
        "could i ask",
        "i have a question",
        "have a question",
        "got a question",
        "quick question",
        "ask you something",
        "ask something",
        "want to ask",
        "wanna ask",
        "one question",
        "can you answer",
      ])
    ) {
      lastTopicRef.current = "prompt";
      return {
        text: "Of course — go right ahead! I'm happy to help.\n\nAsk me anything about Sumit's **projects**, **FlyRank AI internship**, **skills**, **LeetCode stats**, **Google Cloud standing**, **certifications**, or **how to reach him**.",
      };
    }

    // 2. Natural Greetings Handler ("hey", "hello", "hi", "sup", "good morning", etc.)
    const greetingWords = ["hey", "hello", "hi", "heyy", "heyya", "hola", "yo", "sup", "howdy", "greetings", "namaste"];
    const greetingPhrases = ["good morning", "good afternoon", "good evening", "hi there", "hello there", "whats up", "what is up"];
    if (
      hasPhrase(greetingPhrases) ||
      (words.length <= 3 && words.some((w) => greetingWords.includes(w)))
    ) {
      lastTopicRef.current = "greeting";
      return {
        text: "Hey there! Good to meet you. I'm Sumit's portfolio assistant.\n\nWhat are you curious about — his **projects**, **FlyRank AI internship**, **Google Cloud badges**, **LeetCode stats**, or his **resume**?",
        action: { label: "View Portfolio Projects", href: "#projects", type: "scroll" },
      };
    }

    // 3. Small talk ("how are you", "are you ai", "are you real", "who made you")
    if (hasPhrase(["how are you", "how r u", "how is it going", "hows it going", "doing good"])) {
      return {
        text: "Doing great, thanks for asking! Ready to help you explore Sumit's work. What would you like to dive into?",
      };
    }
    if (hasPhrase(["are you real", "are you human", "are you a bot", "are you ai", "who made you", "who built you", "who created you", "what are you"])) {
      return {
        text: "I'm Sumit's built-in **portfolio assistant** — created to help visitors and recruiters quickly explore his verified projects, internship, skills, and achievements without digging through every section. Want a quick overview or his resume?",
        action: { label: "Read About Sumit", href: "#about", type: "scroll" },
      };
    }

    // 4. Short affirmations / conversational continuations ("yes", "sure", "ok", "tell me more", "what else")
    const yesWords = ["yes", "yeah", "yep", "yup", "sure", "ok", "okay", "alright", "definitely", "please", "go ahead"];
    const noWords = ["no", "nope", "nah", "nothing", "not now", "nevermind", "never mind"];
    if (words.length <= 3 && words.some((w) => yesWords.includes(w))) {
      if (lastTopicRef.current === "greeting" || lastTopicRef.current === "prompt" || !lastTopicRef.current) {
        lastTopicRef.current = "projects";
        return {
          text: "Awesome! Here's a quick snapshot of Sumit's top work:\n• **BeyondWord** — PyTorch transformer classifying 8 emotion classes (FastAPI + React)\n• **FlyRank AI Internship** — Jul–Dec 2026 ML Engineering & AI Fluency (36 assignments, 2/2 capstones)\n• **GyanVerse AI** — RAG educational assistant using Sentence Transformers & FAISS/ChromaDB\n• **NextGrade** — Student performance prediction (R² 0.85) live at nextgrade.netlify.app\n\nWhich one should I tell you more about?",
          action: { label: "Explore All Projects", href: "#projects", type: "scroll" },
        };
      }
      return {
        text: "Glad that helps! Feel free to ask about his **skills**, **certifications**, **LeetCode progress**, **education**, or **contact details**.",
        action: { label: "Open Resume Preview", type: "resume" },
      };
    }
    if (words.length <= 3 && (words.some((w) => noWords.includes(w)) || hasPhrase(["thats all", "that is all", "nothing else"]))) {
      return {
        text: "No problem at all! I'm right here if anything else comes up. Feel free to browse the portfolio or reach out to Sumit directly anytime.",
      };
    }

    // 5. Follow-ups ("what else", "tell me more", "anything else", "more info", "summary")
    if (hasPhrase(["what else", "anything else", "tell me more", "more info", "more details", "another", "next", "give me a summary", "overview", "highlights"])) {
      const next = lastTopicRef.current === "achievements" ? "skills" : lastTopicRef.current === "skills" ? "education" : "achievements";
      lastTopicRef.current = next;
      if (next === "achievements") {
        return {
          text: `Here's a quick snapshot of Sumit's live verified metrics:\n• **Google Cloud Skills Boost**: Diamond League (#${m.leaguePosition}), **${m.cloudBadges} badges**, **${m.arcadePoints.toLocaleString()} points**\n• **LeetCode**: **${m.leetcodeSolved} solved** (${m.leetcodeEasy} E / ${m.leetcodeMedium} M / ${m.leetcodeHard} H) · Rating: ${lcRatingText}\n• **GitHub**: **${m.githubRepos} public repos** · **${m.githubContributions} contributions**\n• **Certification Vault**: **${m.totalCertificates} verified credentials** (including 5 FlyRank.ai internship records)\n\nWant details on any specific area?`,
          action: { label: "View Achievements", href: "#achievements", type: "scroll" },
        };
      }
      if (next === "skills") {
        return {
          text: "Sumit's core stack:\n• **Languages**: Python (93%), SQL/MySQL (82%), Java (76%)\n• **ML & DL**: Scikit-learn (88%), PyTorch, Transformers, Ranking Models\n• **GenAI & RAG**: Sentence Transformers, FAISS, ChromaDB, Prompt Engineering\n• **Web & Data**: FastAPI, Flask, Streamlit, Pandas (90%), NumPy (88%), Git",
          action: { label: "Explore Skills Section", href: "#skills", type: "scroll" },
        };
      }
      return {
        text: "Sumit's academic background:\n• **B.Tech CSE (AI & Data Science)** — SRMU (2023–2027), **CGPA 7.98 / 10** (Sem VI SGPA 8.26)\n• **Class XII (CBSE, PCM)** — PM SHRI KV Aliganj, Lucknow — **87.4%**\n• **Class X (CBSE)** — Army Public School, Binnaguri — **75.4%**",
        action: { label: "View Education", href: "#education", type: "scroll" },
      };
    }

    // 6. Help & Guidance Handler
    const helpKeywords = ["help", "need help", "guide", "what can you do", "options", "commands", "how to use", "how does this work", "assist"];
    if (hasPhrase(helpKeywords)) {
      return {
        text: `Here are great things you can ask me:\n• **'What projects has Sumit built?'** — overview of all 8 case studies\n• **'Tell me about his FlyRank AI internship'** — Jul–Dec 2026 ML & AI Fluency record\n• **'How is his Google Cloud standing?'** — Diamond League #${m.leaguePosition} (${m.cloudBadges} badges)\n• **'What are his LeetCode stats?'** — ${m.leetcodeSolved} solved, rating ${lcRatingText}\n• **'Can I see his resume?'** — opens the interactive PDF preview`,
        action: { label: "Open Resume Preview", type: "resume" },
      };
    }

    // 7. Who is Sumit / Identity / Introduction
    if (
      hasPhrase(["who is sumit", "who are you", "about sumit", "tell me about sumit", "introduce sumit", "introduce yourself", "about him"]) ||
      (clean.includes("tell me about") && (clean.includes("yourself") || clean.includes("him")))
    ) {
      lastTopicRef.current = "about";
      return {
        text: `Sumit Kumar is a final-year B.Tech Computer Science student specializing in **AI & Data Science** at SRMU (CGPA 7.98/10), who completed a **Machine Learning Engineering Internship at FlyRank AI (Jul–Dec 2026)**.\n\nHe builds end-to-end ML pipelines, NLP classifiers, and RAG systems — standing in the **Diamond League (#${m.leaguePosition})** on Google Cloud Skills Boost with **${m.cloudBadges} badges** and **${m.leetcodeSolved} LeetCode problems solved**.`,
        action: { label: "Read About Sumit", href: "#about", type: "scroll" },
      };
    }

    // 8. General Projects / Work / Portfolio query
    if (
      hasPhrase(["all projects", "his projects", "what has he built", "what did he build", "show me his work", "his work", "case studies"]) ||
      (words.length <= 2 && (matchesKeyword(clean, "projects") || matchesKeyword(clean, "project") || matchesKeyword(clean, "portfolio")))
    ) {
      lastTopicRef.current = "projects";
      return {
        text: "Sumit has **8 featured projects & case studies**:\n• **BeyondWord** — 8-class emotion classifier (PyTorch, FastAPI, React)\n• **FlyRank AI Internship** — ML ranking & AI Fluency (36 assignments, 2/2 capstones)\n• **GyanVerse AI** — RAG educational assistant (FAISS/ChromaDB, Sentence Transformers)\n• **RailSaarthi (SIH26028)** — Train ETA & delay root-cause prototype\n• **NextGrade** — Student performance predictor (R² 0.85, live on Netlify)\n• **Airline Delay Prediction** — Random Forest (ROC-AUC 0.70 val / 0.67 holdout)\n• **KarigarSetu** — Top 10 at VIVEKA 2k26\n• **AI Exam Proctoring** — Co-authored CV/ML research paper",
        action: { label: "Browse Projects", href: "#projects", type: "scroll" },
      };
    }

    // 9. Why Hire Sumit / Strengths / Availability
    if (hasPhrase(["why hire", "why should we hire", "strengths", "hire sumit", "available", "availability", "open to work", "relocate", "remote", "location", "where is he from", "where does he live", "notice period"])) {
      lastTopicRef.current = "contact";
      return {
        text: `Sumit is based in **Lucknow, India** and is open to **Full-Time, Internship, Remote, or Relocation** roles in Data Science, ML, and AI Engineering.\n\nHighlights:\n1. **Industry Experience**: Completed FlyRank AI ML Internship (Jul–Dec 2026) — 36 assignments, 2/2 capstones\n2. **Applied AI**: BeyondWord (PyTorch/FastAPI) & GyanVerse AI (RAG)\n3. **Consistency**: **${m.cloudBadges} Google Cloud badges** & **${m.leetcodeSolved} LeetCode solved**\n4. **Credentials**: **${m.totalCertificates} verified certificates** in the vault`,
        action: { label: "Get in Touch / Hire", href: "#contact", type: "scroll" },
      };
    }

    // 10. Direct social profile links (GitHub / LinkedIn)
    if (matchesKeyword(clean, "github") && !matchesKeyword(clean, "resume")) {
      lastTopicRef.current = "github";
      return {
        text: `Sumit's GitHub (**@Sumit2003-dev**) currently has **${m.githubRepos} public repositories** and **${m.githubContributions} contributions** across Python, TypeScript, and Jupyter Notebooks.`,
        action: { label: "Visit GitHub Profile", href: "https://github.com/Sumit2003-dev", type: "external" },
      };
    }
    if (matchesKeyword(clean, "linkedin")) {
      return {
        text: "You can connect with Sumit directly on **LinkedIn** at linkedin.com/in/sumit2003-dev/ for roles, collaborations, or project discussions.",
        action: { label: "Open LinkedIn", href: "https://www.linkedin.com/in/sumit2003-dev/", type: "external" },
      };
    }

    // 11. Gratitude & Pleasantries ("thanks", "thank you", "cool", "bye")
    const thanksWords = ["thanks", "thank", "thx", "awesome", "great", "cool", "nice", "perfect", "bye", "goodbye", "appreciate"];
    if (words.some((w) => thanksWords.includes(w)) && clean.length < 32) {
      return {
        text: "You're very welcome! Feel free to ask anything else or reach out directly to Sumit if you'd like to collaborate or discuss a role.",
        action: { label: "Go to Contact Section", href: "#contact", type: "scroll" },
      };
    }

    // 12. Direct Resume Trigger
    if (["resume", "cv", "curriculum vitae", "biodata"].some((kw) => matchesKeyword(clean, kw))) {
      lastTopicRef.current = "resume";
      return {
        text: `Sumit's resume is available to preview right here or download as a PDF. It covers his FlyRank AI ML internship (Jul–Dec 2026), GyanVerse RAG, BeyondWord, **${m.cloudBadges} Google Cloud badges**, and core engineering stack.`,
        action: { label: "Open Resume Preview", type: "resume" },
      };
    }

    // 13. Best Keyword Match Scoring across Knowledge Base (word-boundary safe + live numbers)
    let bestMatch: KnowledgeEntry | null = null;
    let highestScore = 0;

    for (const entry of KNOWLEDGE_BASE) {
      let score = 0;
      for (const kw of entry.keywords) {
        if (matchesKeyword(clean, kw)) {
          score += kw.length > 5 ? 3 : 2;
        }
      }
      if (score > highestScore) {
        highestScore = score;
        bestMatch = entry;
      }
    }

    if (bestMatch && highestScore > 0) {
      let answer = bestMatch.answer;
      // Inject live synced metrics where relevant
      if (bestMatch.keywords.includes("diamond")) {
        lastTopicRef.current = "achievements";
        answer = `Sumit stands in the **Diamond League (Position #${m.leaguePosition})** with a **12-day streak** on Google Cloud Skills Boost (streak/league rank verified Nov 2026), having earned **${m.cloudBadges} skill badges** and **${m.arcadePoints.toLocaleString()} points**, plus **882 lessons, 368 labs, 301 checks, 171 courses, 33 games, and 9 learning paths** (private dashboard verified Dec 18, 2026). He also holds a Google Developer Program Premium membership.`;
      } else if (bestMatch.keywords.includes("leetcode")) {
        lastTopicRef.current = "achievements";
        answer = `Sumit is an active problem solver on **LeetCode** (@sumit2003dev):\n• **${m.leetcodeSolved} Problems Solved**: ${m.leetcodeEasy} Easy, ${m.leetcodeMedium} Medium, ${m.leetcodeHard} Hard (88.85% acceptance, rank #332,009)\n• **Contest Rating**: ${lcRatingText}\n• **Languages**: Python (268), Java (103), MySQL (24)\n• **Consistency**: 160 active days, 72-day max streak, 6 badges including **100 Days Badge 2026**.`;
      } else if (bestMatch.keywords.includes("certificate")) {
        lastTopicRef.current = "certificates";
        answer = answer.replace("56 verified credentials", `${m.totalCertificates} verified credentials`).replace("198 skill badges", `${m.cloudBadges} skill badges`);
      }
      return {
        text: answer,
        action: bestMatch.action,
      };
    }

    // 14. Friendly varied fallback (never robotic or repetitive)
    const fallbacks = [
      {
        text: "Good question — I specialize in Sumit's portfolio, so I might not have the exact answer to that one. Want to ask about his **projects**, **FlyRank internship**, **skills**, **LeetCode stats**, or **certifications**?",
        action: { label: "Explore Projects", href: "#projects", type: "scroll" as const },
      },
      {
        text: "I don't have details on that specifically, though you can always message Sumit directly via email (**sumit.ku5981@gmail.com**). In the meantime, I can walk you through his **resume**, **Google Cloud badges**, or **ML case studies**!",
        action: { label: "Go to Contact", href: "#contact", type: "scroll" as const },
      },
    ];
    const picked = fallbacks[fallbackTurnRef.current % fallbacks.length];
    fallbackTurnRef.current += 1;
    return picked;
  };

  const replyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || isTyping) return;

    const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const userMsg: Message = { id: uid(), sender: "user", text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setIsTyping(true);

    // Optional Server-Side AI Proxy endpoint (keeps API keys completely off client browsers)
    const proxyUrl = import.meta.env.VITE_AI_PROXY_URL;
    if (proxyUrl) {
      try {
        const response = await fetch(proxyUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
        });

        if (response.ok) {
          const data = await response.json();
          const candidateText = data?.reply || data?.answer || data?.content;
          if (candidateText) {
            setMessages((prev) => [
              ...prev,
              {
                id: uid(),
                sender: "ai",
                text: candidateText.trim(),
                action: { label: "View Projects & Experience", href: "#projects", type: "scroll" },
              },
            ]);
            setIsTyping(false);
            return;
          }
        }
      } catch (err) {
        console.warn("AI proxy unavailable, falling back to instant portfolio knowledge engine:", err);
      }
    }

    // Instant Grounded Portfolio Knowledge Engine (Zero client API key exposure)
    replyTimerRef.current = window.setTimeout(() => {
      const result = queryLocalKnowledge(query);
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          sender: "ai",
          text: result.text,
          action: result.action,
        },
      ]);
      setIsTyping(false);
      replyTimerRef.current = null;
    }, 320);
  };

  const handleActionClick = (action?: Message["action"]) => {
    if (!action) return;
    setOpen(false);

    if (action.type === "resume") {
      if (onOpenResume) {
        onOpenResume();
      } else {
        window.open(profile.resume, "_blank", "noopener,noreferrer");
      }
      return;
    }

    if (action.type === "external" && action.href) {
      window.open(action.href, "_blank", "noopener,noreferrer");
      return;
    }

    if (action.href) {
      scrollToId(action.href);
    }
  };

  return (
    <>
      {/* Floating Toggle Button */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[90] flex items-center gap-2.5 rounded-full border border-ember-500/50 bg-[#0d141e]/95 p-2.5 sm:px-4 sm:py-2.5 text-white shadow-glow backdrop-blur-xl transition-all hover:scale-105 hover:border-ember-500 hover:bg-ember-500 hover:text-black group"
        aria-label={open ? "Close Ask Sumit AI Assistant" : "Ask Sumit AI Assistant"}
        aria-expanded={open}
      >
        <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ember-500/20 text-ember-500 group-hover:bg-black/15 group-hover:text-black transition-colors">
          {open ? (
            <X className="h-4 w-4" />
          ) : (
            <>
              <Bot className="h-5 w-5" />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-ember-500 animate-ping" />
            </>
          )}
        </span>
        <span className="hidden pr-1 font-condensed text-sm font-semibold uppercase tracking-wider sm:inline">
          {open ? "Close AI" : "Ask Sumit AI"}
        </span>
      </button>

      {/* Floating Chat Modal */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            role="dialog"
            aria-label="Ask Sumit AI Assistant"
            className="fixed bottom-[4.75rem] sm:bottom-[5.25rem] right-3 sm:right-6 z-[95] flex w-[calc(100vw-1.5rem)] sm:w-[420px] max-w-[440px] max-h-[calc(100dvh-6rem)] sm:max-h-[min(620px,calc(100dvh-7rem))] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#08131e]/95 shadow-2xl backdrop-blur-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-primary text-black shadow-glow">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate font-display text-base sm:text-lg uppercase leading-none tracking-wide text-white">
                    Ask Sumit AI
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-[10.5px] leading-none text-ember-400">
                    <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="truncate">
                      {import.meta.env.VITE_AI_PROXY_URL ? "Secure AI Proxy Mode" : "Smart Semantic Engine"}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {/* Clear Chat */}
                <button
                  onClick={clearChat}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5 text-white/65 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>

                {/* Close Button */}
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Close assistant"
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5 text-white/65 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Chat History */}
            <div className="flex-1 min-h-[220px] sm:min-h-[280px] overflow-y-auto px-4 py-4 space-y-4">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-start gap-2.5 ${m.sender === "user" ? "flex-row-reverse" : ""}`}
                >
                  <span
                    className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-semibold ${
                      m.sender === "user"
                        ? "border-white/20 bg-white/15 text-white"
                        : "border-ember-500/30 bg-ember-500/15 text-ember-400"
                    }`}
                  >
                    {m.sender === "user" ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                  </span>
                  <div
                    className={`min-w-0 max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[12.5px] sm:text-[13px] ${
                      m.sender === "user"
                        ? "rounded-tr-sm bg-ember-500 text-[#1a0e04] font-medium shadow-sm"
                        : "rounded-tl-sm border border-white/10 bg-white/[0.04] text-white/90"
                    }`}
                  >
                    <FormattedText text={m.text} isUser={m.sender === "user"} />
                    {m.action && (
                      <button
                        onClick={() => handleActionClick(m.action)}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-ember-500/30 bg-ember-500/10 px-3 py-1.5 font-condensed text-[11px] font-semibold uppercase tracking-wider text-ember-400 transition-colors hover:border-ember-500/60 hover:bg-ember-500/20 hover:text-white"
                      >
                        {m.action.type === "resume" && <FileText className="h-3.5 w-3.5 shrink-0" />}
                        {m.action.type === "external" && <ExternalLink className="h-3.5 w-3.5 shrink-0" />}
                        {m.action.type === "scroll" && <ArrowRight className="h-3.5 w-3.5 shrink-0" />}
                        <span>{m.action.label}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {isTyping && (
                <div className="flex items-center gap-2 pl-9 text-xs text-white/55">
                  <Bot className="h-3.5 w-3.5 text-ember-500 animate-spin" />
                  <span>Thinking...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Suggestion Chips */}
            <div className="shrink-0 border-t border-white/5 bg-white/[0.015] px-4 py-2.5">
              <p className="mb-1.5 text-[9.5px] font-condensed uppercase tracking-[0.2em] text-white/45">
                Suggested Queries
              </p>
              <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => handleSend(s)}
                    className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-white/70 transition-colors hover:border-ember-500/45 hover:bg-ember-500/10 hover:text-ember-400"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-white/[0.02] px-3.5 py-3"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about projects, internship, skills..."
                className="h-10 w-full min-w-0 rounded-full border border-white/10 bg-white/[0.04] px-4 text-[13px] text-white placeholder-white/40 outline-none transition-colors focus:border-ember-500/70"
              />
              <button
                type="submit"
                disabled={!input.trim() || isTyping}
                aria-label="Send message"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ember-500 text-black shadow-glow transition-all hover:scale-105 disabled:opacity-40 disabled:hover:scale-100"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
