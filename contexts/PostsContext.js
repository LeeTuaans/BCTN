import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const PostsContext = createContext();

const MAX_POSTS = 80; // tighter cap to keep feed lighter

export const PostsProvider = ({ children }) => {
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const hasInitiallyLoaded = useRef(false);
  const isMountedRef = useRef(true);
  
  // Track deleted post IDs for cross-screen sync
  const [deletedPostIds, setDeletedPostIds] = useState(new Set());

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Safe setState wrappers
  const safeSetPosts = useCallback((updater) => {
    if (!isMountedRef.current) return;

    setPosts((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (Array.isArray(next)) {
        // Keep newest items and cap length
        return next.slice(0, MAX_POSTS);
      }
      return next;
    });
  }, []);

  const safeSetDeletedPostIds = useCallback((updater) => {
    if (isMountedRef.current) setDeletedPostIds(updater);
  }, []);

  // Mark a post as deleted (call this when deleting from any screen)
  const markPostAsDeleted = useCallback((postId) => {
    console.log("[PostsContext] Marking post as deleted:", postId);
    safeSetDeletedPostIds(prev => new Set([...prev, postId]));
    // Also remove from posts array
    safeSetPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
  }, [safeSetDeletedPostIds, safeSetPosts]);

  const resetPostsState = useCallback(() => {
    safeSetPosts([]);
    setHasMore(true);
    hasInitiallyLoaded.current = false;
  }, [safeSetPosts]);

  // Clear a deleted post ID after it's been handled
  const clearDeletedPostId = useCallback((postId) => {
    setDeletedPostIds(prev => {
      const next = new Set(prev);
      next.delete(postId);
      return next;
    });
  }, []);

  // Check if a post was deleted
  const isPostDeleted = useCallback((postId) => {
    return deletedPostIds.has(postId);
  }, [deletedPostIds]);

  return (
    <PostsContext.Provider
      value={{
        posts,
        setPosts: safeSetPosts,
        hasMore,
        setHasMore,
        hasInitiallyLoaded,
        // New deletion tracking
        deletedPostIds,
        markPostAsDeleted,
        clearDeletedPostId,
        isPostDeleted,
        resetPostsState,
      }}
    >
      {children}
    </PostsContext.Provider>
  );
};

export const usePosts = () => {
  const context = useContext(PostsContext);
  if (!context) {
    throw new Error('usePosts must be used within PostsProvider');
  }
  return context;
};