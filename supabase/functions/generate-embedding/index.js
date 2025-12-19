import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY')
const EMBEDDING_MODEL = 'text-embedding-3-small'

serve(async (req) => {
  // CORS headers
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    })
  }

  try {
    // Get request data
    const { questionId } = await req.json()

    if (!questionId) {
      throw new Error('questionId is required')
    }

    // Create Supabase client with service role
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get question data
    const { data: question, error: questionError } = await supabase
      .from('forum_questions')
      .select(`
        id,
        title,
        body,
        category:categories(name),
        tags
      `)
      .eq('id', questionId)
      .single()

    if (questionError) throw questionError

    // Build text for embedding
    const categoryName = question.category?.name || ''
    const tagsText = question.tags ? question.tags.join(' ') : ''
    const textForEmbedding = `${question.title} ${question.body} ${categoryName} ${tagsText}`.trim()

    // Generate embedding with OpenAI
    const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: textForEmbedding,
      }),
    })

    if (!embeddingResponse.ok) {
      const errorData = await embeddingResponse.text()
      throw new Error(`OpenAI API error: ${errorData}`)
    }

    const embeddingData = await embeddingResponse.json()
    const embedding = embeddingData.data[0].embedding

    // Save embedding to database
    const { error: updateError } = await supabase
      .from('forum_questions')
      .update({ embedding })
      .eq('id', questionId)

    if (updateError) throw updateError

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Embedding generated successfully',
        questionId 
      }),
      {
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message 
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    )
  }
})
