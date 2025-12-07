import { supabase } from '../lib/supabase'

// ============================================================================
// EMBEDDING GENERATION VIA SUPABASE EDGE FUNCTION
// ============================================================================

/**
 * Generate embedding vector cho question qua Edge Function
 * This is secure because API key is kept server-side
 */
export async function generateEmbedding(questionId) {
  try {
    if (!questionId) {
      throw new Error('questionId is required')
    }

    // Call Supabase Edge Function
    const { data, error } = await supabase.functions.invoke('generate-embedding', {
      body: { questionId }
    })

    if (error) throw error

    return {
      success: true,
      data: data,
    }
  } catch (error) {
    console.error('generateEmbedding error:', error)
    return {
      success: false,
      error: error.message || 'Không thể generate embedding',
    }
  }
}

// Remove unused functions - now handled by Edge Function

/**
 * Generate và save embedding cho 1 câu hỏi
 * (Gọi hàm này khi admin approve câu hỏi)
 */
export async function generateAndSaveQuestionEmbedding(questionId) {
  try {
    // Call Edge Function to generate and save embedding
    return await generateEmbedding(questionId)
  } catch (error) {
    console.error('generateAndSaveQuestionEmbedding error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get full question data for embedding generation (kept for backward compatibility)
 */
export async function getQuestionForEmbedding(questionId) {
  try {
    const { data, error } = await supabase
      .from('forum_questions')
      .select('id, title, body')
      .eq('id', questionId)
      .single()

    if (error) throw error

    return {
      success: true,
      data: data,
    }
  } catch (error) {
    console.error('getQuestionForEmbedding error:', error)
    return { success: false, error: error.message }
  }
}
