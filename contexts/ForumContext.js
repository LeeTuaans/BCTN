const { createContext, useState, useRef, useContext, useCallback } = require("react");

const ForumContext = createContext();
const MAX_QUESTIONS = 80; // tighter cap to keep list lighter

export const ForumProvider = ({children}) => {
  // Questions state
  const [questions, setQuestions] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const hasInitiallyLoaded = useRef(false);

  // Filters state
  const [selectedFaculty, setSelectedFaculty] = useState(null); // null = "Tất cả"
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [sortBy, setSortBy] = useState('recent'); // 'recent', 'top', 'unanswered'

  // Faculties & Categories data
  const [faculties, setFaculties] = useState([]);
  const [categories, setCategories] = useState([]);

  // Current question detail (when viewing detail screen)
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [currentAnswers, setCurrentAnswers] = useState([]);

   // Reset filters
  const resetFilters = useCallback(() => {
    setSelectedFaculty(null);
    setSelectedCategory(null);
    setSortBy('recent');
  }, []);


  // Safe setter that trims list
  const safeSetQuestions = useCallback((updater) => {
    setQuestions((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (Array.isArray(next)) {
        return next.slice(0, MAX_QUESTIONS);
      }
      return next;
    });
  }, []);

  // Reset all state (when unmounting or navigating away)
  const resetForumState = useCallback(() => {
    safeSetQuestions([]);
    setHasMore(true);
    hasInitiallyLoaded.current = false;
    resetFilters();
    setCurrentQuestion(null);
    setCurrentAnswers([]);
  }, [resetFilters, safeSetQuestions]);

  return (
    <ForumContext.Provider
      value={{
        // Questions
        questions,
        setQuestions: safeSetQuestions,
        hasMore,
        setHasMore,
        hasInitiallyLoaded,

        // Filters
        selectedFaculty,
        setSelectedFaculty,
        selectedCategory,
        setSelectedCategory,
        sortBy,
        setSortBy,
        resetFilters,

        // Faculties & Categories
        faculties,
        setFaculties,
        categories,
        setCategories,

        // Current question detail
        currentQuestion,
        setCurrentQuestion,
        currentAnswers,
        setCurrentAnswers,

        // Reset
        resetForumState,
      }}
    >
      {children}
    </ForumContext.Provider>
  );
};

export const useForum = () => {
  const context = useContext(ForumContext);
  if (!context) {
    throw new Error('useForum must be used within ForumProvider');
  }
  return context;
};