import Constants from 'expo-constants';
import { OpenAI } from "openai";
import { supabase } from '../lib/supabase';
// ============================================================================
// OPENAI CLIENT SETUP
// ============================================================================
// const openai = new OpenAI({
//   apiKey: Constans.expoConfig.extra.openaiApiKey || process.env.OPENAI_API_KEY,
//   dangerouslyAllowBrowser: true,
// });
const getOpenAIApiKey = () => {
  // Try expoConfig first (Expo Go/Dev)
  if (Constants.expoConfig?.extra?.openaiApiKey) {
    return Constants.expoConfig.extra.openaiApiKey;
  }
  // Fallback to manifest2 (EAS Build)
  if (Constants.manifest2?.extra?.expoClient?.extra?.openaiApiKey) {
    return Constants.manifest2.extra.expoClient.extra.openaiApiKey;
  }
  // Fallback to manifest (Classic builds)
  if (Constants.manifest?.extra?.openaiApiKey) {
    return Constants.manifest.extra.openaiApiKey;
  }
  // Last resort: check process.env (for Metro bundler)
  if (process.env.OPENAI_API_KEY) {
    return process.env.OPENAI_API_KEY;
  }
  console.warn(' OPENAI_API_KEY not found. AI search will not work.');
  return null;
};

let openai = null;
const getOpenAIClient = () => {
  if (!openai) {
    const apiKey = getOpenAIApiKey();
    if (!apiKey) {
      throw new Error('Missing OPENAI_API_KEY. Please add it to your .env file.');
    }
    openai = new OpenAI({
      apiKey: apiKey,
      dangerouslyAllowBrowser: true,
    });
  }
  return openai;
};

  
const EMBEDDING_MODEL = "text-embedding-3-small";
const EBEDDING_DIMENSION = 1536;

// ============================================================================
// EMBEDDING GENERATION
// ============================================================================

/**
 * Generate embedding vector cho 1 text
 */
export const generateEmbedding = async (text) => {
  try {
    if(!text || text.length === 0) {
      throw new Error('Text không được rỗng');
    }

     const client = getOpenAIClient();
    const response = await client.embeddings.create({
      model: EMBEDDING_MODEL,
      input: text.trim(),
    });

    return {
      success: true,
      data: response.data[0].embedding,
    };
  } catch (error) {
    console.log('generateEmbedding catch error:', error);
    return {
      success: false,
      msg: error.message || 'Không thể generate embedding',
    };
  }
};

/**
 * Generate embedding cho câu hỏi (title + body + tags)
 */
export const generateQuestionEmbedding = async (question) => {
  try {
    const { title, body, tags } = question;

    // Combine title, body, và tags thành 1 text
    let text = `${title}\n${body}`

    //Optional: thêm tags nếu có
    if(tags && tags.length> 0) {
      text += `\n${tags.join(' ')}`;
    }

    return await generateEmbedding(text);
  } catch (error) {
    console.log('generateQuestionEmbedding catch error:', error);
    return {
      success: false,
      msg: error.message,
    };
  }
};

/**
 * Save embedding vào database
 */
export const saveQuestionEmbedding = async (questionId, embedding) => {
  try {
    // Check if embedding already exists
    const { data: existing } = await supabase
      .from('question_embeddings')
      .select('id')
      .eq('question_id', questionId)
      .maybeSingle();

    if (existing) {
      // Update existing embedding
      const { data, error } = await supabase
        .from('question_embeddings')
        .update({ embedding: embedding })
        .eq('question_id', questionId)
        .select()
        .single();

      if (error) {
        console.log('saveQuestionEmbedding update error:', error);
        return { success: false, msg: 'Không thể cập nhật embedding' };
      }

      return { success: true, data };
    } else {
      // Insert new embedding
      const { data, error } = await supabase
        .from('question_embeddings')
        .insert({
          question_id: questionId,
          embedding: embedding,
        })
        .select()
        .single();

      if (error) {
        console.log('saveQuestionEmbedding insert error:', error);
        return { success: false, msg: 'Không thể lưu embedding' };
      }

      return { success: true, data };
    }
  } catch (error) {
    console.log('saveQuestionEmbedding catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Generate và save embedding cho 1 câu hỏi
 * (Gọi hàm này ngay sau khi tạo câu hỏi mới)
 */
export const generateAndSaveQuestionEmbedding = async (question) => {
  try {
    // Generate embedding
    const embeddingRes = await generateQuestionEmbedding(question);
    if(!embeddingRes.success) {
      return embeddingRes;
    }

    const saveRes = await saveQuestionEmbedding(question.id, embeddingRes.data);
    return saveRes;
  } catch (error) {
    console.log('generateAndSaveQuestionEmbedding error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// SEMANTIC SEARCH
// ============================================================================
/**
 * Search câu hỏi bằng AI semantic similarity
 */
export const searchQuestionsByAI = async (query, options = {}) => {
  try {
    const {
      threshold = 0.5,
      limit = 10,
      category_id = null,
    } = options;

    // generate embedding cho query
    const embeddingRes = await generateEmbedding(query);
    if(!embeddingRes.success) {
      return embeddingRes;
    }

    const queryEmbedding = embeddingRes.data;

    // Search trong DB = vector similarity
    const {data: similarQuestions, error} = await supabase.rpc(
      'search_questions_by_embedding',
      {
        query_embedding: queryEmbedding,
        match_threshold: threshold,
        match_count: limit,
      }
    );

    if(error) {
      console.log('searchQuestionsByAI RPC error:', error);
      return { success: false, msg: 'Lỗi khi tìm kiếm' };
    }

    if(!similarQuestions || similarQuestions.length === 0) {
      return { success: true, data: [] };
    }

    // Get full question data
    const questionIds = similarQuestions.map(q => q.question_id);

    let query2 = supabase
      .from('forum_questions')
      .select(`
        *,
        user: users!forum_questions_user_id_fkey (id, name, image),
        category: categories!forum_questions_category_id_fkey (id, name, slug, color)
      `)
      .in('id', questionIds);

    // Filter by category if specified
    if(category_id) {
      query2 = query2.eq('category_id', category_id);
    }

    const {data: questions, error: questionsError} = await query2;

    if(questionsError) {
      console.log('searchQuestionsByAI questions error:', questionsError);
      return { success: false, msg: 'Không thể tải câu hỏi' };
    }

    // Attach similarity scores và sort
    const questionsWithScore = questions.map(q => {
      const match = similarQuestions.find(sq => sq.question_id === q.id);
      return {
        ...q,
        similarity: match?.similarity || 0, 
      };
    });

    // Sort by similarity DESC
    questionsWithScore.sort((a,b) => b.similarity - a.similarity);

    return {
      success: true,
      data: questionsWithScore,
    };
  } catch (error) {
    console.log('searchQuestionsByAI catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Hybrid search: Kết hợp keyword + AI search
 * (Dùng khi user muốn kết quả tốt nhất)
 */
export const hybridSearch = async (query, options = {}) => {
  try {
    // Run both searchs in parallel
    const [aiResults, keywordResults] = await Promise.all([
      searchQuestionsByAI(query, {...options, limit: 20}),
      keywordSearch(query, {...options, limit: 20}),
    ]);

    if(!aiResults.success || !keywordResults.success){
      // Fallback to whichever worked
      return aiResults.success ? aiResults : keywordResults;
    }

    //Merge results (remove duplicates, prefer AI results)
    const mergedMap = new Map();

    // Add AI results first (higher priority)
    aiResults.data.forEach(q => {
      mergedMap.set(q.id, {...q, source: 'ai'});
    });

    // Add keyword results if not already present
    keywordResults.data.forEach(q => {
      if(!mergedMap.has(q.id)) {
        mergedMap.set(q.id, {...q, source: 'keyword'});
      }
    });

    const merged = Array.from(mergedMap.values());
    
    // Limit results
    const limited = merged.slice(0, options.limit || 10);

    return {
      success: true,
      data: limited,
    };
  } catch (error) {
    console.log('hybridSearch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Keyword search (fallback khi AI search fail)
 */
const keywordSearch = async (query, options = {}) => {
  try {
    const { limit = 10, category_id = null } = options;

    let dbQuery = supabase
      .from('forum_questions')
      .select(`
        *,
        user: users!forum_questions_user_id_fkey (id, name, image),
        category: categories!forum_questions_category_id_fkey (id, name, slug, color)
      `)
      .or(`title.ilike.%${query}%,body.ilike.%${query}%`)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (category_id) {
      dbQuery = dbQuery.eq('category_id', category_id);
    }

    const { data, error } = await dbQuery;

    if (error) throw error;

    return { success: true, data: data || [] };
  } catch (error) {
    console.log('keywordSearch error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// BATCH OPERATIONS
// ============================================================================

/**
 * Generate embeddings cho tất cả câu hỏi chưa có embedding
 * (Chạy 1 lần sau khi setup xong)
 */
export const generateAllMissingEmbeddings = async () => {
  try {
    console.log(' Bắt đầu generate embeddings...');

    // Step 1: Get all questions
    const { data: allQuestions, error: questionsError } = await supabase
      .from('forum_questions')
      .select('id, title, body, tags')
      .order('id', { ascending: true });

    if (questionsError) {
      console.log(' Error loading questions:', questionsError);
      return { success: false, msg: questionsError.message };
    }

    if (!allQuestions || allQuestions.length === 0) {
      console.log(' Không có questions nào trong database');
      return { success: true, processed: 0 };
    }

    console.log(` Tìm thấy ${allQuestions.length} questions`);

    // Step 2: Get existing embeddings
    const { data: existingEmbeddings, error: embeddingsError } = await supabase
      .from('question_embeddings')
      .select('question_id');

    if (embeddingsError) {
      console.log('Error loading embeddings:', embeddingsError);
      return { success: false, msg: embeddingsError.message };
    }

    // Step 3: Filter questions that don't have embeddings
    const existingIds = new Set(
      (existingEmbeddings || []).map(e => e.question_id)
    );

    const questionsNeedEmbeddings = allQuestions.filter(
      q => !existingIds.has(q.id)
    );

    if (questionsNeedEmbeddings.length === 0) {
      console.log(' Tất cả questions đã có embeddings!');
      return { success: true, processed: 0 };
    }

    console.log(` Cần generate embeddings cho ${questionsNeedEmbeddings.length} questions`);

    // Step 4: Process in batches
    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < questionsNeedEmbeddings.length; i++) {
      const question = questionsNeedEmbeddings[i];

      console.log(` [${i + 1}/${questionsNeedEmbeddings.length}] Processing question #${question.id}`);

      const result = await generateAndSaveQuestionEmbedding(question);

      if (result.success) {
        successCount++;
        console.log(`    Success`);
      } else {
        errorCount++;
        console.log(`    Failed: ${result.msg}`);
      }

      // Rate limiting: Wait 100ms between requests (max 600 requests/min)
      if (i < questionsNeedEmbeddings.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    console.log(` Hoàn thành! Success: ${successCount}, Errors: ${errorCount}`);

    return {
      success: true,
      processed: successCount,
      errors: errorCount,
    };
  } catch (error) {
    console.log('generateAllMissingEmbeddings catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Regenerate embeddings cho tất cả câu hỏi
 * (Dùng khi muốn update embeddings với model mới)
 */
export const regenerateAllEmbeddings = async () => {
  try {
    // Delete all existing embeddings
    await supabase.from('question_embeddings').delete().neq('id', 0);

    // Generate new embeddings
    return await generateAllMissingEmbeddings();
  } catch (error) {
    console.log('regenerateAllEmbeddings error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Check xem câu hỏi đã có embedding chưa
 */
export const hasEmbedding = async (questionId) => {
  try {
    const { data } = await supabase
      .from('question_embeddings')
      .select('id')
      .eq('question_id', questionId)
      .maybeSingle();

    return !!data;
  } catch (error) {
    console.log('hasEmbedding error:', error);
    return false;
  }
};

/**
 * Get embedding statistics
 */
export const getEmbeddingStats = async () => {
  try {
    const { count: totalQuestions } = await supabase
      .from('forum_questions')
      .select('*', { count: 'exact', head: true });

    const { count: totalEmbeddings } = await supabase
      .from('question_embeddings')
      .select('*', { count: 'exact', head: true });

    return {
      success: true,
      data: {
        totalQuestions: totalQuestions || 0,
        totalEmbeddings: totalEmbeddings || 0,
        coverage: totalQuestions > 0 
          ? ((totalEmbeddings / totalQuestions) * 100).toFixed(1) 
          : 0,
      },
    };
  } catch (error) {
    console.log('getEmbeddingStats error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// EXPORT
// ============================================================================

export default {
  generateEmbedding,
  generateQuestionEmbedding,
  saveQuestionEmbedding,
  generateAndSaveQuestionEmbedding,
  searchQuestionsByAI,
  hybridSearch,
  generateAllMissingEmbeddings,
  regenerateAllEmbeddings,
  hasEmbedding,
  getEmbeddingStats,
};