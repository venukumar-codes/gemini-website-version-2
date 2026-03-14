import { motion, useInView, AnimatePresence } from "motion/react";
import { 
  Trophy, 
  Users, 
  Clock, 
  Activity, 
  Calendar, 
  Target, 
  Dumbbell, 
  Megaphone, 
  Zap, 
  Instagram, 
  MessageCircle, 
  ChevronRight,
  ArrowRight,
  Quote,
  Award,
  ThumbsUp,
  Plus,
  Send,
  Menu,
  X,
  Mail,
  Timer,
  Medal
} from "lucide-react";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { CANDIDATE_DATA } from "./constants";
import { db, auth, googleProvider } from "./firebase";
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  doc, 
  updateDoc, 
  increment,
  getDocFromServer
} from "firebase/firestore";
import { signInWithPopup, onAuthStateChanged, User } from "firebase/auth";

// --- Error Handling ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}


const IconMap: Record<string, any> = {
  Trophy,
  Users,
  Clock,
  Activity,
  Calendar,
  Target,
  Dumbbell,
  Megaphone,
  Zap,
};

// --- Components ---

interface StatCounterProps {
  value: string;
  label: string;
  icon: string;
  key?: any;
}

const StatCounter = ({ value, label, icon: IconName }: StatCounterProps) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true });
  const [count, setCount] = useState(0);
  const Icon = IconMap[IconName];

  useEffect(() => {
    if (isInView) {
      let start = 0;
      const end = parseInt(value);
      if (start === end) return;

      let totalMiliseconds = 2000;
      let incrementTime = (totalMiliseconds / end);

      let timer = setInterval(() => {
        start += 1;
        setCount(start);
        if (start === end) clearInterval(timer);
      }, incrementTime);
    }
  }, [isInView, value]);

  return (
    <div ref={ref} className="flex flex-col items-center text-center p-6 bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
      <div className="w-12 h-12 bg-navy/5 rounded-full flex items-center justify-center text-navy mb-4">
        <Icon size={24} />
      </div>
      <div className="text-4xl font-black text-navy mb-1 font-display">
        {count}{value.includes('+') || value.includes('%') ? value.replace(/\d+/, '') : '+'}
      </div>
      <div className="text-xs uppercase font-bold tracking-widest text-gray-400">{label}</div>
    </div>
  );
};

interface Suggestion {
  id: string;
  text: string;
  author: string;
  likes: number;
  supports: number;
  timestamp: number;
}

const FloatingSportsIcons = () => {
  const icons = [
    { Icon: Trophy, top: "10%", left: "5%", delay: 0 },
    { Icon: Activity, top: "20%", right: "10%", delay: 1 },
    { Icon: Target, bottom: "15%", left: "15%", delay: 2 },
    { Icon: Dumbbell, bottom: "25%", right: "5%", delay: 3 },
    { Icon: Zap, top: "40%", left: "20%", delay: 4 },
    { Icon: Award, top: "60%", right: "20%", delay: 5 },
    { Icon: Timer, top: "15%", left: "45%", delay: 1.5 },
    { Icon: Medal, bottom: "10%", right: "45%", delay: 2.5 },
  ];

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-[0.03] lg:opacity-[0.07]">
      {icons.map((item, idx) => (
        <motion.div
          key={idx}
          initial={{ y: 0, rotate: 0 }}
          animate={{ y: [0, -30, 0], rotate: [0, 10, 0] }}
          transition={{ duration: 6, repeat: Infinity, delay: item.delay, ease: "easeInOut" }}
          style={{ 
            position: "absolute", 
            top: item.top, 
            left: item.left, 
            right: item.right, 
            bottom: item.bottom 
          }}
        >
          <item.Icon size={120} />
        </motion.div>
      ))}
    </div>
  );
};

function AppContent() {
  const [scrolled, setScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [newSuggestion, setNewSuggestion] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "supported">("recent");
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  // Test connection to Firestore
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. ");
        }
      }
    }
    testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
      if (currentUser?.displayName) {
        setAuthorName(currentUser.displayName);
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync suggestions with Firestore
  useEffect(() => {
    const q = query(collection(db, "suggestions"), orderBy("timestamp", "desc"));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedSuggestions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Suggestion[];
      setSuggestions(fetchedSuggestions);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "suggestions");
    });

    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    
    return () => {
      unsubscribe();
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleAddSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSuggestion.trim() || !authorName.trim()) return;

    const suggestionData = {
      text: newSuggestion.trim(),
      author: authorName.trim(),
      likes: 0,
      supports: 0,
      timestamp: Date.now(),
    };

    try {
      await addDoc(collection(db, "suggestions"), suggestionData);
      setNewSuggestion("");
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, "suggestions");
    }
  };

  const handleLike = async (id: string) => {
    try {
      const suggestionRef = doc(db, "suggestions", id);
      await updateDoc(suggestionRef, {
        likes: increment(1)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `suggestions/${id}`);
    }
  };

  const handleSupport = async (id: string) => {
    try {
      const suggestionRef = doc(db, "suggestions", id);
      await updateDoc(suggestionRef, {
        supports: increment(1)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `suggestions/${id}`);
    }
  };

  const sortedSuggestions = useMemo(() => {
    return [...suggestions].sort((a, b) => {
      if (sortBy === "recent") return b.timestamp - a.timestamp;
      return b.supports - a.supports;
    });
  }, [suggestions, sortBy]);

  const navItems = [
    { name: "Home", href: "#home" },
    { name: "Vision", href: "#vision" },
    { name: "Promises", href: "#promises" },
    { name: "Experience", href: "#experience" },
    { name: "Suggestions", href: "#suggestions" },
    { name: "Contact", href: "#contact" },
  ];

  return (
    <div className="min-h-screen bg-white text-navy font-sans selection:bg-gold selection:text-navy">
      {/* Navigation */}
      <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled ? "bg-white/90 backdrop-blur-xl py-4 shadow-sm border-b border-gray-100" : "bg-transparent py-8"}`}>
        <div className="max-w-7xl mx-auto px-6 flex justify-between items-center">
          <a href="#home" className="flex items-center gap-3 group">
            <div className="w-10 h-10 bg-navy rounded-lg flex items-center justify-center text-gold font-black text-lg transition-transform group-hover:rotate-12">
              BT
            </div>
            <div className="hidden sm:block">
              <h1 className="font-display font-bold text-sm tracking-tighter uppercase">{CANDIDATE_DATA.name} ✊</h1>
              <p className="text-[10px] text-navy/40 uppercase tracking-[0.2em] font-bold">Sports Secretary Candidate</p>
            </div>
          </a>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-8">
            {navItems.map((item) => (
              <a 
                key={item.name} 
                href={item.href} 
                className="text-[11px] font-bold uppercase tracking-[0.2em] text-navy/60 hover:text-navy transition-colors"
              >
                {item.name}
              </a>
            ))}
            <button className="bg-navy text-gold px-6 py-2.5 rounded-full text-[11px] font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-navy/20">
              Vote Tejesh✊
            </button>
          </div>

          {/* Mobile Menu Button */}
          <button className="lg:hidden text-navy" onClick={() => setIsMenuOpen(!isMenuOpen)}>
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {/* Mobile Nav Overlay */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden bg-white border-b border-gray-100 overflow-hidden"
            >
              <div className="flex flex-col p-6 gap-4">
                {navItems.map((item) => (
                  <a 
                    key={item.name} 
                    href={item.href} 
                    onClick={() => setIsMenuOpen(false)}
                    className="text-sm font-bold uppercase tracking-widest text-navy/60"
                  >
                    {item.name}
                  </a>
                ))}
                <button className="bg-navy text-gold py-4 rounded-xl font-black uppercase tracking-widest text-sm">
                  Vote Tejesh✊
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Hero Section */}
      <section id="home" className="relative min-h-screen flex items-center pt-20 overflow-hidden bg-white">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-r from-white via-white/90 to-transparent z-10" />
          <motion.img 
            initial={{ scale: 1.1 }}
            animate={{ scale: 1 }}
            transition={{ duration: 10, repeat: Infinity, repeatType: "reverse" }}
            src="https://images.unsplash.com/photo-1517649763962-0c623066013b?q=80&w=2070&auto=format&fit=crop" 
            className="w-full h-full object-cover opacity-[0.08] grayscale"
            alt="Hero Background"
            referrerPolicy="no-referrer"
          />
          <FloatingSportsIcons />
          <div className="speed-line top-[20%] left-[-100px] rotate-12" />
          <div className="speed-line top-[40%] right-[-100px] -rotate-12" />
          <div className="speed-line bottom-[30%] left-[10%] rotate-45" />
        </div>

        <div className="max-w-7xl mx-auto px-6 relative z-20 w-full">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
              className="order-2 lg:order-1"
            >
              <span className="inline-block px-3 py-1 bg-navy/5 border border-navy/10 rounded-full text-[10px] font-bold uppercase tracking-[0.3em] mb-8 text-navy">
                IIT Patna • Sophomore Elections 2026
              </span>
              <h2 className="text-7xl md:text-9xl font-display font-black leading-[0.85] uppercase tracking-tighter mb-8 text-navy">
                {CANDIDATE_DATA.name.split(' ')[0]}<br />
                {CANDIDATE_DATA.name.split(' ')[1]}
              </h2>
              <p className="text-2xl md:text-3xl font-light italic text-navy/60 mb-12 tracking-tight">
                "{CANDIDATE_DATA.slogan}"
              </p>
              
              <div className="flex flex-wrap gap-6 mb-16">
                <button className="group bg-navy text-gold px-10 py-5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center gap-3 hover:bg-navy/90 transition-all shadow-xl shadow-navy/20">
                  Vote Tejesh✊ <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </button>
                <button className="px-10 py-5 rounded-2xl font-black uppercase tracking-widest text-xs border border-navy/10 hover:bg-navy/5 transition-all">
                  Read Manifesto
                </button>
              </div>
            </motion.div>

            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="relative order-1 lg:order-2 mb-12 lg:mb-0"
            >
              <div className="aspect-[4/5] rounded-[40px] overflow-hidden bg-navy/5 border border-navy/10 relative group max-w-md mx-auto lg:max-w-none">
                <img 
                  src="https://lh3.googleusercontent.com/d/1zyFrd6FSpBnvkO1-BZZ9y27QK7V3KFuK" 
                  className="w-full h-full object-cover transition-all duration-1000"
                  alt="Banoth Tejesh"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    // If the Google Drive link fails, try to load a local file if the user uploaded one
                    if (!e.currentTarget.src.includes('candidate.jpg')) {
                      e.currentTarget.src = "/candidate.jpg";
                    }
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy/40 to-transparent" />
                <div className="absolute bottom-8 left-8 right-8 p-8 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl">
                  <Quote size={24} className="text-gold mb-4" />
                  <p className="text-white font-medium italic leading-relaxed">
                    "Sports is not just about winning; it's about the character we build and the community we create."
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-24 bg-light-gray relative z-30">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid md:grid-cols-3 gap-8">
            {CANDIDATE_DATA.stats.map((stat, idx) => (
              <StatCounter key={idx} label={stat.label} value={stat.value} icon={stat.icon} />
            ))}
          </div>
        </div>
      </section>

      {/* Vision Section */}
      <section id="vision" className="py-32 relative overflow-hidden bg-white">
        <div className="absolute inset-0 bg-grid-sports opacity-50" />
        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="max-w-4xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h3 className="text-[10px] font-black uppercase tracking-[0.5em] text-gold mb-6">The Vision</h3>
              <h2 className="text-5xl md:text-6xl font-display font-black uppercase tracking-tighter leading-none mb-12">
                Stronger Sports,<br />Stronger Campus.
              </h2>
              <p className="text-xl md:text-2xl text-navy/60 leading-relaxed font-light italic">
                "My vision for IIT Patna is to create an inclusive and high-performance sports culture. I believe that every student, regardless of their skill level, should have access to professional-grade equipment, well-maintained grounds, and a competitive environment that fosters growth, discipline, and unity."
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Promises Section */}
      <section id="promises" className="py-32 bg-navy text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-court-lines opacity-10" />
        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="flex flex-col md:flex-row justify-between items-end gap-8 mb-20">
            <div>
              <h3 className="text-[10px] font-black uppercase tracking-[0.5em] text-gold mb-6">The Agenda</h3>
              <h2 className="text-5xl md:text-6xl font-display font-black uppercase tracking-tighter leading-none">
                My Promises.
              </h2>
            </div>
            <p className="text-white/40 max-w-xs text-sm uppercase tracking-widest font-bold leading-relaxed">
              Actionable plans to elevate the sports ecosystem at IIT Patna.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {CANDIDATE_DATA.promises.map((promise, idx) => {
              const Icon = IconMap[promise.icon];
              return (
                <motion.div
                  key={idx}
                  whileHover={{ y: -8 }}
                  className="bg-white/5 border border-white/10 p-10 rounded-[40px] hover:bg-white/10 transition-all group"
                >
                  <div className="flex items-center gap-4 mb-6">
                    <div className="w-12 h-12 bg-gold rounded-2xl flex items-center justify-center text-navy group-hover:scale-110 transition-transform shrink-0">
                      <Icon size={24} />
                    </div>
                    <h4 className="text-2xl font-display font-black uppercase tracking-tight group-hover:text-gold transition-colors">
                      {promise.title}
                    </h4>
                  </div>
                  
                  <div className="mb-8">
                    <p className="text-xs font-black uppercase tracking-[0.2em] text-gold/60 mb-2">
                      The Objective
                    </p>
                    <p className="text-lg font-light italic text-white/80 leading-relaxed">
                      "{promise.description}"
                    </p>
                  </div>

                  {promise.points && (
                    <div className="space-y-4">
                      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30">
                        Key Actions
                      </p>
                      <ul className="space-y-4">
                        {promise.points.map((point, pIdx) => (
                          <li key={pIdx} className="flex gap-4 text-sm text-white/50 group-hover:text-white/80 transition-colors leading-relaxed">
                            <div className="w-1.5 h-1.5 rounded-full bg-gold mt-2 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Experience Section */}
      <section id="experience" className="py-32 bg-white relative overflow-hidden">
        <div className="absolute -right-20 top-1/2 -translate-y-1/2 opacity-[0.03] pointer-events-none">
          <Trophy size={600} />
        </div>
        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="grid lg:grid-cols-2 gap-24 items-start">
            <div>
              <h3 className="text-[10px] font-black uppercase tracking-[0.5em] text-gold mb-6">The Background</h3>
              <h2 className="text-5xl md:text-6xl font-display font-black uppercase tracking-tighter leading-none mb-16">
                Proven<br />Experience.
              </h2>
              
              <div className="space-y-12">
                {CANDIDATE_DATA.experience.map((exp, idx) => (
                  <div key={idx} className="group cursor-default">
                    <div className="flex items-center gap-4 mb-4">
                      <span className="text-[10px] font-black text-gold opacity-40">0{idx + 1}</span>
                      <h4 className="text-2xl font-display font-black uppercase tracking-tight group-hover:text-navy transition-colors">
                        {exp.title}
                      </h4>
                    </div>
                    <p className="text-navy/40 pl-8 border-l border-navy/10 group-hover:border-gold transition-colors leading-relaxed">
                      {exp.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-light-gray rounded-[40px] p-12 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 opacity-5">
                <Award size={120} />
              </div>
              <h3 className="text-3xl font-display font-black uppercase tracking-tight mb-8">Leadership</h3>
              <p className="text-navy/60 leading-relaxed mb-12 italic">
                "I have been actively involved in the sports community since my first day at IIT Patna. From representing the institute at Inter-IIT meets to organizing local tournaments, I understand the challenges and the potential of our athletes."
              </p>
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 bg-navy rounded-full flex items-center justify-center text-gold">
                  <Trophy size={32} />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-navy/40">Represented IIT Patna</p>
                  <p className="text-sm font-bold">Inter-IIT Sports Meet</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Suggestions Section */}
      <section id="suggestions" className="py-32 bg-light-gray relative overflow-hidden">
        <div className="absolute inset-0 bg-grid-sports opacity-30" />
        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="text-center max-w-3xl mx-auto mb-20">
            <h3 className="text-[10px] font-black uppercase tracking-[0.5em] text-gold mb-6">Student Voice</h3>
            <h2 className="text-5xl md:text-6xl font-display font-black uppercase tracking-tighter leading-none mb-8">
              Your Suggestions Matter.
            </h2>
            <p className="text-lg text-navy/60 leading-relaxed">
              Apart from my plans, I would love to hear your ideas to improve sports at IIT Patna. Share your suggestions and support others.
            </p>
          </div>

          <div className="max-w-2xl mx-auto mb-16">
            {!user ? (
              <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm text-center mb-8">
                <p className="text-navy/60 mb-6 font-medium">Please sign in to share your suggestions.</p>
                <button 
                  onClick={handleLogin}
                  className="bg-navy text-gold px-8 py-4 rounded-xl font-black uppercase tracking-widest text-xs flex items-center gap-3 mx-auto hover:scale-105 transition-all"
                >
                  Sign in with Google
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddSuggestion} className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex-1">
                    <input 
                      type="text" 
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Your Name"
                      className="w-full bg-white border border-gray-200 rounded-2xl px-6 py-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-navy/5 focus:border-navy transition-all shadow-sm"
                      required
                    />
                  </div>
                  <button 
                    onClick={() => auth.signOut()}
                    className="px-4 text-[10px] font-black uppercase tracking-widest text-navy/40 hover:text-navy transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
                <div className="relative">
                  <input 
                    type="text" 
                    value={newSuggestion}
                    onChange={(e) => setNewSuggestion(e.target.value)}
                    placeholder="Share your idea (e.g., New volleyball net for Kalam ground)"
                    className="w-full bg-white border border-gray-200 rounded-2xl px-8 py-6 pr-16 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-navy/5 focus:border-navy transition-all shadow-sm"
                    required
                  />
                  <button 
                    type="submit"
                    className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-navy text-gold rounded-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all"
                  >
                    <Send size={18} />
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex justify-center gap-4 mb-12">
            <button 
              onClick={() => setSortBy("recent")}
              className={`px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${sortBy === "recent" ? "bg-navy text-gold shadow-lg" : "bg-white text-navy/40 border border-gray-200"}`}
            >
              Most Recent
            </button>
            <button 
              onClick={() => setSortBy("supported")}
              className={`px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${sortBy === "supported" ? "bg-navy text-gold shadow-lg" : "bg-white text-navy/40 border border-gray-200"}`}
            >
              Most Supported
            </button>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <AnimatePresence mode="popLayout">
              {sortedSuggestions.map((suggestion) => (
                <motion.div
                  layout
                  key={suggestion.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm hover:shadow-md transition-shadow relative group"
                >
                  {suggestion.supports >= 20 && (
                    <div className="absolute -top-3 -right-3 bg-gold text-navy px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg animate-bounce">
                      🔥 Popular Suggestion
                    </div>
                  )}
                  <p className="text-sm font-medium text-navy/80 mb-4 leading-relaxed min-h-[60px]">
                    "{suggestion.text}"
                  </p>
                  <div className="flex items-center gap-2 mb-8">
                    <div className="w-6 h-6 bg-navy/5 rounded-full flex items-center justify-center text-navy/40">
                      <Users size={12} />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-navy/40">
                      {suggestion.author}
                    </span>
                  </div>
                  <div className="flex gap-4 pt-6 border-t border-gray-50">
                    <button 
                      onClick={() => handleLike(suggestion.id)}
                      className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-navy/40 hover:text-navy transition-colors"
                    >
                      <ThumbsUp size={14} /> {suggestion.likes}
                    </button>
                    <button 
                      onClick={() => handleSupport(suggestion.id)}
                      className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-navy/40 hover:text-navy transition-colors"
                    >
                      <Plus size={14} /> Support ({suggestion.supports})
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-32 bg-navy text-white text-center overflow-hidden relative">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-gold via-transparent to-transparent" />
        </div>
        
        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
          >
            <h2 className="text-6xl md:text-8xl font-display font-black uppercase tracking-tighter leading-none mb-12">
              Let's build a stronger<br />sports culture together.
            </h2>
            <div className="flex flex-wrap justify-center gap-8 mb-16">
              <a 
                href="https://chat.whatsapp.com/BsujybH1IQg46qimYWXizp?mode=gi_t" 
                target="_blank"
                rel="noopener noreferrer"
                className="bg-gold text-navy px-12 py-6 rounded-2xl font-black uppercase tracking-widest text-sm hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-gold/20"
              >
                Join the Campaign
              </a>
              <a 
                href="mailto:banothu_2503mm01@iitp.ac.in"
                className="px-12 py-6 rounded-2xl font-black uppercase tracking-widest text-sm border border-white/20 hover:bg-white/5 transition-all"
              >
                Send an Email
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Neon Glow Line */}
      <div className="neon-glow-line w-full z-40" />

      {/* Footer */}
      <footer className="py-12 bg-navy border-t border-white/5">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8 mb-12">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center text-gold font-black text-sm">
                BT
              </div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white">
                {CANDIDATE_DATA.name} ✊ • Sophomore Sports Secretary Candidate
              </p>
            </div>

            <div className="flex gap-6">
              <a href="https://www.instagram.com/BanothTejesh/" className="text-white hover:text-gold transition-colors">
                <Instagram size={20} />
              </a>
              <a href="https://wa.me/919347034674" className="text-white hover:text-gold transition-colors">
                <MessageCircle size={20} />
              </a>
            </div>

            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white">
              © 2025 • IIT Patna
            </p>
          </div>

          {/* Developer Credits */}
          <div className="border-t border-white/5 pt-12 text-center space-y-6">
            <div className="space-y-2">
              <p className="text-[9px] font-black uppercase tracking-[0.4em] text-white/20">
                Website Design & Development
              </p>
              <h4 className="text-sm font-bold text-white/50 tracking-tight">
                Venu Kumar Guguloth
              </h4>
              <p className="text-[10px] text-white/30 font-medium tracking-wide">
                CSE | IIT Patna • 2503CS05
              </p>
            </div>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8">
              <a 
                href="mailto:guguloth_2503cs05@iitp.ac.in" 
                className="flex items-center gap-2 text-[10px] text-white/20 hover:text-gold transition-colors font-bold uppercase tracking-widest"
              >
                <Mail size={12} />
                guguloth_2503cs05@iitp.ac.in
              </a>
              <a 
                href="https://www.instagram.com/venu_kumar_guguloth?utm_source=qr&igsh=MTU5b3M2ajJrYnNjZg==" 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-[10px] text-white/20 hover:text-gold transition-colors font-bold uppercase tracking-widest"
              >
                <Instagram size={12} />
                @venu_kumar_guguloth
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return <AppContent />;
}
