import React, { createContext, useContext, useRef, useState } from 'react';

const PostsContext = createContext();

export const PostsProvider = ({ children }) => {
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const hasInitiallyLoaded = useRef(false);

  return (
    <PostsContext.Provider
      value={{
        posts,
        setPosts,
        hasMore,
        setHasMore,
        hasInitiallyLoaded,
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