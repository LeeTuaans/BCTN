import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { uploadFile } from './imageService';
import { createNotification } from './notificationService';

// Folder names for storage
const FORUM_IMAGE_FOLDER = 'questionImages';
const FORUM_VIDEO_FOLDER = 'questionVideos';

/**
 * Lấy tất cả faculties
 */
export const getFaculties = async () => {
  try {
    const { data, error } = await supabase
      .from('faculties')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.log('getFaculties error:', error);
      return { success: false, msg: 'Không thể tải lĩnh vực' };
    }

    return { success: true, data: data || [] };
  } catch (error) {
    console.log('getFaculties error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Lấy tất cả categories (tùy chọn filter theo faculty)
 */
export const getCategories = async (facultyId = null) => {
  try {
    let query = supabase
      .from('categories')
      .select(`*,
        faculty:faculties!categories_faculty_id_fkey (id, name, slug, color)
      `)
      .order('question_count', { ascending: false });

    if(facultyId) {
      query = query.eq('faculty_id', facultyId);
    }

    const { data, error } = await query;
    if(error) {
      console.log('getCategories error:', error);
      return { success: false, msg: 'Không thể tải categories' };
    }

    return { success: true, data: data || []};
  } catch (error) {
    console.log('getCategories error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Lấy 1 category theo slug
 */
export const getCategoryBySlug = async (slug) => {
  try {
    const {data, error} = await supabase
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .single();

    if(error) {
      console.log('getCategoryBySlug error:', error);
      return { success: false, msg: 'Category không tồn tại' };
    }

    return {success: true, data};
  } catch (error) {
    console.log('getCategoryBySlug error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// QUESTIONS - CRUD
// ============================================================================

/**
 * Tạo câu hỏi mới
 */
export const createQuestion = async (question) => {
  try {
    // Upload file (image or video) if provided
    if (question.file && typeof question.file === 'object') {
      const isImage = question.file.type === 'image';
      const folderName = isImage ? FORUM_IMAGE_FOLDER : FORUM_VIDEO_FOLDER;
      
      const fileResult = await uploadFile(folderName, question.file.uri, isImage);
      if (fileResult.success) {
        question.file = fileResult.data; // Store file path
      } else {
        return fileResult; // Return error if upload fails
      }
    }

    const {data, error} = await supabase
      .from('forum_questions')
      .insert(question)
      .select(`*,
        user: users!forum_questions_user_id_fkey (id, name, image),
        category: categories!forum_questions_category_id_fkey (id, name, slug,  color)
      `)
      .single();

    if(error) {
      console.log('createQuestion error:', error);
      return { success: false, msg: 'Không thể tạo câu hỏi' };
    }

    // NOTE: Embedding sẽ được tạo bởi component (createQuestion.jsx)
    // sau khi question được tạo thành công để tránh duplicate

    return { success: true, data };
  } catch (error) {
    console.log('createQuestion catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Load tags for multiple questions
 */
export const loadTagsForQuestions = async (questions) => {
  if (!questions || questions.length === 0) {
    return questions;
  }

  try {
    // Get all question IDs
    const questionIds = questions.map(q => q.id);

    // Fetch all tags for these questions in one query
    const { data: questionTags, error } = await supabase
      .from('question_tags')
      .select('question_id, forum_tags(id, name, slug, color)')
      .in('question_id', questionIds);

    if (error) {
      console.log('loadTagsForQuestions error:', error);
      // Return questions without tags if error
      return questions.map(q => ({ ...q, tags: [] }));
    }

    // Group tags by question_id
    const tagsByQuestion = {};
    questionTags.forEach(qt => {
      if (!tagsByQuestion[qt.question_id]) {
        tagsByQuestion[qt.question_id] = [];
      }
      tagsByQuestion[qt.question_id].push(qt.forum_tags);
    });

    // Attach tags to questions
    const questionsWithTags = questions.map(question => ({
      ...question,
      tags: tagsByQuestion[question.id] || []
    }));

    return questionsWithTags;
  } catch (error) {
    console.log('loadTagsForQuestions catch error:', error);
    return questions.map(q => ({ ...q, tags: [] }));
  }
};

/**
 * Lấy danh sách câu hỏi với filter, sort, pagination
 * options - { limit, offset, category_id, faculty_id, user_id, sort, search }
 */
export const getQuestions = async (options = {}) => {
  try {
    const {
      limit = 20,
      offset = 0,
      category_id = null,
      faculty_id = null,
      user_id = null,
      sort = 'recent', // 'recent', 'top', 'unanswered'
      search = null,
      status = 'approved', // default only approved questions are public
    } = options;

    let query = supabase
      .from('forum_questions')
      .select(`*,
        user: users!forum_questions_user_id_fkey (id, name, image),
        category: categories!forum_questions_category_id_fkey (
          id, name, slug, color,
          faculty:faculties!categories_faculty_id_fkey(id, name, slug, color)
        )
        `, { count: 'exact' })
        .range(offset, offset + limit - 1);

    // Filter by category
    if(category_id) {
      query = query.eq('category_id', category_id);
    }

    // Filter by faculty (through category)
    if(faculty_id){
      const {data: facultyCategories } = await supabase
        .from('categories')
        .select('id')
        .eq('faculty_id', faculty_id);

      if(facultyCategories && facultyCategories.length > 0) {
        const categoryIds = facultyCategories.map(c => c.id);
        query = query.in('category_id', categoryIds);
      } else {
        // Không có category nào trong faculty này
        return { success: true, data: [], count: 0 };
      }
    }

    // Filter by user
    if (user_id) {
      query = query.eq('user_id', user_id);
    }

    // Text search (title + body)
    if (search && search.trim()) {
      // Split search into keywords
      const keywords = search.trim().toLowerCase().split(/\s+/); // Split by spaces
      
      if (keywords.length === 1) {
        // Single keyword - simple search
        query = query.or(`title.ilike.%${keywords[0]}%,body.ilike.%${keywords[0]}%`);
      } else {
        // Multiple keywords - search for each word
        const conditions = keywords.map(keyword => 
          `title.ilike.%${keyword}%,body.ilike.%${keyword}%`
        );
        
        // Match ANY keyword (OR logic)
        query = query.or(conditions.join(','));
      }
    }

    // Filter by status (skip when requesting all)
    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    // Sorting
    switch (sort) {
      case 'top':
        query = query.order('net_score', { ascending: false });
        break;
      case 'unanswered':
        query = query.eq('is_answered', false).order('created_at', { ascending: false });
        break;
      case 'recent':
      default:
        query = query.order('created_at', { ascending: false });
        break;
    }

    const {data, error, count} = await query;

    if(error) {
      console.log('getQuestions error:', error);
      return { success: false, msg: 'Không thể tải câu hỏi' };
    }
    
    // LOAD TAGS FOR ALL QUESTIONS
    const questionsWithTags = await loadTagsForQuestions(data || []);
    
    return {success: true, data: questionsWithTags, count};
  } catch (error) {
    console.log('getQuestions catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Lấy chi tiết 1 câu hỏi theo ID
 * Bao gồm: user, category, faculty, votes, answers với đầy đủ thông tin
 * View tracking: Mỗi user chỉ tính 1 view trong 24h, không tính view của chủ question
 */
export const getQuestionById = async (questionId, userId = null) => {
  try {
    // === FETCH QUESTION DATA FIRST ===
    const { data: question, error: questionError } = await supabase
      .from('forum_questions')
      .select(`
        *,
        user: users!forum_questions_user_id_fkey (id, name, image, role),
        category: categories!forum_questions_category_id_fkey (
          id, name, slug, color,
          faculty:faculties!categories_faculty_id_fkey(id, name, slug, color)
        )
      `)
      .eq('id', questionId)
      .single();

    if (questionError) {
      console.log('getQuestionById error:', questionError);
      return { success: false, msg: 'Không tìm thấy câu hỏi' };
    }

    // === VIEW TRACKING WITH COUNT INCREMENT ===
    // Only count views from authenticated users who are NOT the question author
    if (userId && userId !== question.user_id) {
      const viewKey = `question_view_${questionId}_${userId}`;
      const lastView = await AsyncStorage.getItem(viewKey);
      const now = new Date().getTime();
      
      // Check if this is a new view (not viewed in last 24h)
      const shouldCountView = !lastView || now - parseInt(lastView) > 24 * 60 * 60 * 1000;
      
      if (shouldCountView) {
        // INCREMENT VIEW COUNT IN DATABASE
        const { error: incrementError } = await supabase.rpc(
          'increment_question_view_count',
          { question_id_param: questionId }
        );
        
        if (incrementError) {
          console.log('Increment view_count error:', incrementError);
        } else {
          console.log('View count incremented for question', questionId);
        }
                
        //  Update local cache and question object
        if (!incrementError) {
          await AsyncStorage.setItem(viewKey, now.toString());
          // Update question object for immediate UI update
          question.view_count = question.view_count + 1;
        }
      }
    }

    // === LOAD TAGS ===
    const { data: questionTags, error: tagsError } = await supabase
      .from('question_tags')
      .select('forum_tags(id, name, slug, color)')
      .eq('question_id', questionId);

    if (tagsError) {
      console.log('getTags error:', tagsError);
      question.tags = [];
    } else {
      question.tags = questionTags.map(qt => qt.forum_tags);
    }

    // === GET USER'S VOTE STATUS ===
    let userVote = null;
    if (userId) {
      const { data: voteData } = await supabase
        .from('question_votes')
        .select('vote_type')
        .eq('question_id', questionId)
        .eq('user_id', userId)
        .single();
      
      if (voteData) {
        userVote = voteData.vote_type;
      }
    }

    // === GET ANSWERS WITH FULL DETAILS ===
    const { data: answers, error: answersError } = await supabase
      .from('forum_answers')
      .select(`
        *,
        user:users!forum_answers_user_id_fkey (id, name, image, role)
      `)
      .eq('question_id', questionId)
      .order('is_accepted', { ascending: false })
      .order('net_score', { ascending: false })
      .order('created_at', { ascending: true });

    if (answersError) {
      console.log('getAnswers error:', answersError);
      return {
        success: true,
        data: {
          ...question,
          answers: [],
          userVote
        }
      };
    }

    // Get vote status for each answer (if user logged in)
    let answersWithVotes = answers || [];
    if (userId && answers && answers.length > 0) {
      const answerIds = answers.map(a => a.id);
      const { data: answerVotes } = await supabase
        .from('answer_votes')
        .select('answer_id, vote_type')
        .in('answer_id', answerIds)
        .eq('user_id', userId);

      const voteMap = {};
      if (answerVotes) {
        answerVotes.forEach(v => {
          voteMap[v.answer_id] = v.vote_type;
        });
      }

      answersWithVotes = answers.map(answer => ({
        ...answer,
        userVote: voteMap[answer.id] || null
      }));
    }

    return {
      success: true,
      data: {
        ...question,
        answers: answersWithVotes,
        userVote
      }
    };

  } catch (error) {
    console.log('getQuestionById catch error:', error);
    return { success: false, msg: error.message };
  }
};

 /**
 * Update câu hỏi
 */
export const updateQuestion = async (questionId, updates) => {
  try {
    const { data, error } = await supabase
      .from('forum_questions')
      .update(updates)
      .eq('id', questionId)
      .select()
      .single();

    if (error) {
      console.log('updateQuestion error:', error);
      return { success: false, msg: 'Không thể cập nhật câu hỏi' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('updateQuestion catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Xóa câu hỏi
 */
export const deleteQuestion = async (questionId) => {
  try {
    // Fetch question to get file path (if exists)
    const { data: question, error: fetchError } = await supabase
      .from('forum_questions')
      .select('file')
      .eq('id', questionId)
      .single();

    if (fetchError) {
      console.log('deleteQuestion fetch error:', fetchError);
      return { success: false, msg: 'Không tìm thấy câu hỏi' };
    }

    // Delete file from Storage if exists
    if (question?.file) {
      console.log('Deleting file from Storage:', question.file);
      const { error: storageError } = await supabase.storage
        .from('uploads')
        .remove([question.file]);

      if (storageError) {
        console.log('deleteQuestion storage error:', storageError);
        // Continue with question deletion even if file deletion fails
      } else {
        console.log('File deleted successfully from Storage');
      }
    }

    // Delete question from database
    const { error } = await supabase
      .from('forum_questions')
      .delete()
      .eq('id', questionId);

    if (error) {
      console.log('deleteQuestion error:', error);
      return { success: false, msg: 'Không thể xóa câu hỏi' };
    }

    console.log('Question deleted successfully');
    return { success: true };
  } catch (error) {
    console.log('deleteQuestion error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// ANSWERS - CRUD
// ============================================================================

/**
 * Tạo câu trả lời mới
 */
export const createAnswer = async (answer) => {
  try {
    const {data, error} = await supabase
      .from('forum_answers')
      .insert(answer)
      .select(`*,
        user: users!forum_answers_user_id_fkey (id, name, image, role)  
      `)
      .single();

    if(error) {
      console.log('createAnswer error:', error);
      return { success: false, msg: 'Không thể tạo câu trả lời' }
    }

    // NOTIFICATION: New Answer on Question
    // Fetch question to get owner
    const { data: question } = await supabase
      .from('forum_questions')
      .select('user_id, title')
      .eq('id', answer.question_id)
      .single();

    if (question && question.user_id !== answer.user_id) {
      await createNotification({
        senderId: answer.user_id,
        receiverId: question.user_id,
        title: "đã trả lời câu hỏi của bạn",
        data: JSON.stringify({ 
          questionId: answer.question_id,
          answerId: data.id,
          questionTitle: question.title
        }),
      });
    }

    return { success: true, data };
  } catch (error) {
    console.log('createAnswer catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Lấy tất cả answers của 1 question
 * Kèm theo votes và comments
 */
export const getAnswersByQuestionId = async (questionId) => {
  try {
    const {data: answer, error} = await supabase
      .from('forum_answers')
      .select(`*,
        user: users!forum_answers_user_id_fkey (id, name, image, role)  
      `)
      .eq('question_id', questionId)
      .order('created_at', { ascending: true });
    
    if(error) {
      console.log('getAnswersByQuestionId error:', error);
      return { success: false, msg: 'Không thể tải câu trả lời' };
    }

    // Get votes for all answers
    const answerIds = answer.map(a => a.id);
    if(answerIds.length > 0) {
      const {data: votes} = await supabase
        .from('answer_votes')
        .select('answer_id, user_id, vote_type')
        .in('answer_id', answerIds);
      
      // Attach votes to answers
      answer.forEach(answer => {
        answer.votes = votes?.filter(v => v.answer_id === answer.id) || [];
      });

      // Get comments for all answers
      const {data: comments} =await supabase
        .from('answer_comments')
        .select(`*,
          user: users!answer_comments_user_id_fkey (id, name, image)
        `)
        .in('answer_id', answerIds)
        .order('created_at', { ascending: true });

      // Attach comments to answers
      answer.forEach(answer => {
        answer.comments = comments?.filter(c => c.answer_id === answer.id) || [];
      });
    }

    return { success: true, data: answer || [] };
  } catch (error) {
    console.log('getAnswersByQuestionId error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Update answer
 */
export const updateAnswer = async (answerId, updates) => {
  try {
    const {data, error} = await supabase
      .from('forum_answers')
      .update(updates)
      .eq('id', answerId)
      .select()
      .single();

    if( error ) {
      console.log('updateAnswer error:', error);
      return { success: false, msg: 'Không thể cập nhật câu trả lời' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('updateAnswer catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Accept/unaccept answer
 */
export const toggleAcceptAnswer = async (answerId, isAccepted) => {
  return updateAnswer(answerId, { is_accepted: isAccepted });
};

/**
 * Xóa answer
 */
export const deleteAnswer = async (answerId) => {
  try {
    const {error} = await supabase
      .from('forum_answers')
      .delete()
      .eq('id', answerId);

    
    if(error) {
      console.log('deleteAnswer error:', error);
      return { success: false, msg: 'Không thể xóa câu trả lời' };
    }

    return { success: true };
  } catch (error) {
    console.log('deleteAnswer catch error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// VOTES - Question & Answer
// ============================================================================

/**
 * Vote câu hỏi (upvote/downvote)
 **/
export const voteQuestion = async (questionId, userId, voteType) => {
  try {
    // Check if user already voted
    const {data: existingVote} = await supabase
      .from('question_votes')
      .select('*')
      .eq('question_id', questionId)
      .eq('user_id', userId)
      .maybeSingle();

    const oldVote = existingVote?.vote_type || null;

    if(existingVote) {
      // Same vote -> remove (toggle off)
      if(existingVote.vote_type === voteType) {
        const {error} = await supabase
          .from('question_votes')
          .delete()
          .eq('id', existingVote.id);

        if (error) throw error;
        return { 
          success: true, 
          action: 'removed',
          oldVote,
          newVote: null
        };
      } else {
        // Different vote -> update
        const {error} = await supabase
          .from('question_votes')
          .update({ vote_type: voteType })
          .eq('id', existingVote.id);

        if (error) throw error;
        return { 
          success: true, 
          action: 'updated',
          oldVote,
          newVote: voteType
        };
      }
    } else {
      // New vote -> insert
      const { error } = await supabase
        .from('question_votes')
        .insert({ question_id: questionId, user_id: userId, vote_type: voteType });

      if (error) throw error;
      return { 
        success: true, 
        action: 'created',
        oldVote: null,
        newVote: voteType
      };
    }
  } catch (error) {
    console.log('voteQuestion catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Vote câu trả lời
 */
export const voteAnswer = async (answerId, userId, voteType) => {
  try {
    const {data: existingVote} = await supabase
      .from('answer_votes')
      .select('*')
      .eq('answer_id', answerId)
      .eq('user_id', userId)
      .maybeSingle();

    const oldVote = existingVote?.vote_type || null;

    if(existingVote) {
      if(existingVote.vote_type === voteType) {
        // remove vote
        const {error} = await supabase
          .from('answer_votes')
          .delete()
          .eq('id', existingVote.id);

        if(error) throw error;
        return { 
          success: true, 
          action: 'removed',
          oldVote,
          newVote: null,
          answerId
        };
      } else {
        // update vote
        const {error} = await supabase
          .from('answer_votes')
          .update({ vote_type: voteType })
          .eq('id', existingVote.id);

        if(error) throw error;
        return { 
          success: true, 
          action: 'updated',
          oldVote,
          newVote: voteType,
          answerId
        };
      }
    } else {
      // create new vote
      const { error } = await supabase
        .from('answer_votes')
        .insert({ answer_id: answerId, user_id: userId, vote_type: voteType });

      if (error) throw error;
      return { 
        success: true, 
        action: 'created',
        oldVote: null,
        newVote: voteType,
        answerId
      };
    }
  } catch (error) {
    console.log('voteAnswer catch error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// COMMENTS - Question & Answer
// ============================================================================

/**
 * Thêm comment cho question
 */
export const addQuestionComment = async (questionId, userId, body) => {
  try {
    const {data, error} = await supabase
      .from('question_comments')
      .insert({ question_id: questionId, user_id: userId, body })
      .select(`
        *,
        user: users!question_comments_user_id_fkey (id, name, image)
      `)
      .single();

    if(error) {
      console.log('addQuestionComment error:', error);
      return { success: false, msg: 'Không thể thêm comment' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('addQuestionComment catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Thêm comment cho answer
 */
export const addAnswerComment = async (answerId, userId, body) => {
  try {
    const {data, error} = await supabase
      .from('answer_comments')
      .insert({
        answer_id: answerId, 
        user_id: userId, 
        body: body.trim(),
      })
      .select(`*,
        user: users!answer_comments_user_id_fkey (id, name, image)
      `)
      .single();

    if(error) {
      console.log('addAnswerComment error:', error);
      return { success: false, msg: 'Không thể thêm comment' };
    }

    // NOTIFICATION: Comment on Answer
    // Fetch answer to get owner and question info
    const { data: answer } = await supabase
      .from('forum_answers')
      .select('user_id, question_id')
      .eq('id', answerId)
      .single();

    if (answer && answer.user_id !== userId) {
      // Fetch question title for context
      const { data: question } = await supabase
        .from('forum_questions')
        .select('title')
        .eq('id', answer.question_id)
        .single();

      await createNotification({
        senderId: userId,
        receiverId: answer.user_id,
        title: "đã bình luận về câu trả lời của bạn",
        data: JSON.stringify({ 
          questionId: answer.question_id,
          answerId: answerId,
          commentId: data.id,
          questionTitle: question?.title || ''
        }),
      });
    }

    return { success: true, data };
  } catch (error) {
    console.log('addAnswerComment catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Xóa question comment
 */
export const deleteQuestionComment = async (commentId) => {
  try {
    const {error} = await supabase
      .from('question_comments')
      .delete()
      .eq('id', commentId);

    if(error) {
      console.log('deleteQuestionComment error:', error);
      return { success: false, msg: 'Không thể xóa comment' };
    }

    return { success: true };
  } catch (error) {
    console.log('deleteQuestionComment catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Xóa answer comment
 */
export const deleteAnswerComment = async (commentId) => {
  try {
    const {error} = await supabase
      .from('answer_comments')
      .delete()
      .eq('id', commentId);

    if(error) {
      console.log('deleteAnswerComment error:', error);
      return { success: false, msg: 'Không thể xóa comment' };
    }

    return { success: true };
  } catch (error) {
    console.log('deleteAnswerComment catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get all comments for an answer
 */
export const getAnswerComments = async (answerId) => {
  try {
    const { data, error } = await supabase
      .from('answer_comments')
      .select(`
        *,
        user:users!answer_comments_user_id_fkey (id, name, image)
      `)
      .eq('answer_id', answerId)
      .order('created_at', { ascending: true });

    if (error) {
      console.log('getAnswerComments error:', error);
      return { success: false, msg: 'Không thể tải bình luận' };
    }

    return { success: true, data: data || [] };
  } catch (error) {
    console.log('getAnswerComments catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Update answer comment
 */
export const updateAnswerComment = async (commentId, body) => {
  try {
    const { data, error } = await supabase
      .from('answer_comments')
      .update({ body: body.trim() })
      .eq('id', commentId)
      .select()
      .single();

    if (error) {
      console.log('updateAnswerComment error:', error);
      return { success: false, msg: 'Không thể cập nhật bình luận' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('updateAnswerComment catch error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Check if user voted on question
 */
export const getUserQuestionVote = async (questionId, userId) => {
  try {
    const {data} = await supabase
      .from('question_votes')
      .select('vote_type')
      .eq('question_id', questionId)
      .eq('user_id', userId)
      .maybeSingle();

    return data?.vote_type || 0; // 0 = no vote, 1 = upvote, -1 = downvote
  } catch (error) {
    console.log('getUserQuestionVote catch error:', error);
    return 0;
  }
};

/**
 * Check if user voted on answer
 */
export const getUserAnswerVote = async (answerId, userId) => {
  try {
    const {data} = await supabase
      .from('answer_votes')
      .select('vote_type')
      .eq('answer_id', answerId)
      .eq('user_id', userId)
      .maybeSingle();

    return data?.vote_type || 0;
  } catch (error) {
    console.log('getUserAnswerVote catch error:', error);
    return 0;
  }
};

/**
 * Get user's questions
 */
export const getUserQuestions = async (userId, limit = 10) => {
  return getQuestions({ user_id: userId, limit, status: 'all' })
};

/**
 * Get user's answers
 */
export const getUserAnswers = async (userId, limit = 10) => {
  try {
    const { data, error } = await supabase
      .from('forum_answers')
      .select(`
        *,
        question: forum_questions!forum_answers_question_id_fkey (id, title)
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return { success: true, data: data || [] };
  } catch (error) {
    console.log('getUserAnswers catch error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// STATS
// ============================================================================

/**
 * Get forum statistics
 */
export const getForumStats = async () => {
  try {
    const { count: totalQuestions } = await supabase
      .from('forum_questions')
      .select('*', { count: 'exact', head: true });

    const { count: totalAnswers } = await supabase
      .from('forum_answers')
      .select('*', { count: 'exact', head: true });

    const { count: unansweredQuestions } = await supabase
      .from('forum_questions')
      .select('*', { count: 'exact', head: true })
      .eq('is_answered', false);

    return {
      success: true,
      data: {
        totalQuestions: totalQuestions || 0,
        totalAnswers: totalAnswers || 0,
        unansweredQuestions: unansweredQuestions || 0,
      },
    };
  } catch (error) {
    console.log('getForumStats error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// TAG OPERATIONS (ADD THIS SECTION)
// ============================================================================

/**
 * Get all tags (optionally filter by faculty)
 */
export const getTags = async (facultyId = null) => {
  try {
    let query = supabase
      .from('forum_tags')
      .select('id, name, slug, description, color, question_count, faculty_id')
      .order('question_count', { ascending: false });

    if (facultyId) {
      query = query.eq('faculty_id', facultyId);
    }

    const { data, error } = await query;

    if (error) {
      console.log('getTags error:', error);
      return { success: false, msg: 'Không thể tải tags' };
    }

    return { success: true, data: data || [] };
  } catch (error) {
    console.log('getTags error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Search tags by name
 */
export const searchTags = async (query, facultyId = null) => {
  try {
    if (!query || query.trim().length === 0) {
      return { success: true, data: [] };
    }

    let dbQuery = supabase
      .from('forum_tags')
      .select('id, name, slug, description, color, question_count')
      .ilike('name', `%${query}%`)
      .order('question_count', { ascending: false })
      .limit(20);

    if (facultyId) {
      dbQuery = dbQuery.eq('faculty_id', facultyId);
    }

    const { data, error } = await dbQuery;

    if (error) {
      console.log('searchTags error:', error);
      return { success: false, msg: 'Không thể tìm tags' };
    }

    return { success: true, data: data || [] };
  } catch (error) {
    console.log('searchTags error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get popular tags
 */
export const getPopularTags = async (limit = 20) => {
  try {
    const { data, error } = await supabase
      .from('forum_tags')
      .select('id, name, slug, color, question_count, faculty_id')
      .gt('question_count', 0)
      .order('question_count', { ascending: false })
      .limit(limit);

    if (error) {
      console.log('getPopularTags error:', error);
      return { success: false, msg: 'Không thể tải tags phổ biến' };
    }

    return { success: true, data: data || [] };
  } catch (error) {
    console.log('getPopularTags error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get tag by slug
 */
export const getTagBySlug = async (slug) => {
  try {
    const { data, error } = await supabase
      .from('forum_tags')
      .select('*, faculty:faculties(id, name, color)')
      .eq('slug', slug)
      .single();

    if (error) {
      console.log('getTagBySlug error:', error);
      return { success: false, msg: 'Không tìm thấy tag' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('getTagBySlug error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get tag by ID
 */
export const getTagById = async (tagId) => {
  try {
    const { data, error } = await supabase
      .from('forum_tags')
      .select('*, faculty:faculties(id, name, color)')
      .eq('id', tagId)
      .single();

    if (error) {
      console.log('getTagById error:', error);
      return { success: false, msg: 'Không tìm thấy tag' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('getTagById error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// QUESTION-TAG OPERATIONS
// ============================================================================

/**
 * Create question with tags
 */
export const createQuestionWithTags = async (questionData, tagIds) => {
  try {
    // 1. Create question (this handles file upload)
    const questionResult = await createQuestion(questionData);
    
    if (!questionResult.success) {
      return questionResult; // Return error from createQuestion
    }

    const question = questionResult.data;

    // 2. Link tags (if any)
    if (tagIds && tagIds.length > 0) {
      const tagLinks = tagIds.map(tagId => ({
        question_id: question.id,
        tag_id: tagId
      }));

      const { error: tagsError } = await supabase
        .from('question_tags')
        .insert(tagLinks);

      if (tagsError) {
        console.log('linkTags error:', tagsError);
        // Question created but tags failed - still return success
      }
    }

    return { success: true, data: question };
  } catch (error) {
    console.log('createQuestionWithTags error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Update question tags
 */
export const updateQuestionTags = async (questionId, newTagIds) => {
  try {
    // 1. Delete old tags
    await supabase
      .from('question_tags')
      .delete()
      .eq('question_id', questionId);

    // 2. Insert new tags
    if (newTagIds && newTagIds.length > 0) {
      const tagLinks = newTagIds.map(tagId => ({
        question_id: questionId,
        tag_id: tagId
      }));

      const { error } = await supabase
        .from('question_tags')
        .insert(tagLinks);

      if (error) {
        console.log('updateQuestionTags error:', error);
        return { success: false, msg: 'Không thể cập nhật tags' };
      }
    }

    return { success: true };
  } catch (error) {
    console.log('updateQuestionTags error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get questions by tag ID
 */
export const getQuestionsByTag = async (tagId, options = {}) => {
  try {
    const {
      limit = 20,
      offset = 0,
      sort = 'recent',
    } = options;

    // Build query with joins
    let query = supabase
      .from('question_tags')
      .select(`
        question_id,
        forum_questions!inner (
          *,
          user:users!forum_questions_user_id_fkey (id, name, image),
          category:categories!forum_questions_category_id_fkey (
            id, name, slug, color,
            faculty:faculties!categories_faculty_id_fkey (id, name)
          )
        )
      `, { count: 'exact' })
      .eq('tag_id', tagId)
      .eq('forum_questions.status', 'approved');

    // Sorting
    switch (sort) {
      case 'top':
        query = query.order('net_score', { 
          foreignTable: 'forum_questions',
          ascending: false 
        });
        break;
      case 'unanswered':
        query = query
          .eq('forum_questions.is_answered', false)
          .order('created_at', { 
            foreignTable: 'forum_questions',
            ascending: false 
          });
        break;
      case 'recent':
      default:
        query = query.order('created_at', { 
          foreignTable: 'forum_questions',
          ascending: false 
        });
        break;
    }

    // Pagination
    query = query.range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      console.log('getQuestionsByTag error:', error);
      return { success: false, msg: 'Không thể tải câu hỏi' };
    }

    // Flatten the nested structure
    const questions = data.map(item => item.forum_questions);

    return { 
      success: true, 
      data: questions || [], 
      count: count || 0 
    };
  } catch (error) {
    console.log('getQuestionsByTag error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get question with tags
 */
export const getQuestionWithTags = async (questionId) => {
  try {
    // Get question
    const { data: question, error: questionError } = await supabase
      .from('forum_questions')
      .select(`
        *,
        user:users!forum_questions_user_id_fkey (id, name, image),
        category:categories!forum_questions_category_id_fkey (
          id, name, slug, color,
          faculty:faculties!categories_faculty_id_fkey (id, name, slug, color)
        )
      `)
      .eq('id', questionId)
      .single();

    if (questionError) {
      console.log('getQuestion error:', questionError);
      return { success: false, msg: 'Không tìm thấy câu hỏi' };
    }

    // Get tags
    const { data: questionTags, error: tagsError } = await supabase
      .from('question_tags')
      .select('forum_tags(id, name, slug, color)')
      .eq('question_id', questionId);

    if (tagsError) {
      console.log('getTags error:', tagsError);
      // Continue without tags
      question.tags = [];
    } else {
      // Flatten tags
      question.tags = questionTags.map(qt => qt.forum_tags);
    }

    return { success: true, data: question };
  } catch (error) {
    console.log('getQuestionWithTags error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get related questions by shared tags
 */
export const getRelatedQuestionsByTags = async (questionId, limit = 5) => {
  try {
    // 1. Get tags of current question
    const { data: currentTags, error: tagsError } = await supabase
      .from('question_tags')
      .select('tag_id')
      .eq('question_id', questionId);

    if (tagsError || !currentTags || currentTags.length === 0) {
      return { success: true, data: [] };
    }

    const tagIds = currentTags.map(t => t.tag_id);

    // 2. Find questions with overlapping tags
    const { data, error } = await supabase
      .from('question_tags')
      .select(`
        question_id,
        forum_questions!inner (
          *,
          user:users!forum_questions_user_id_fkey (id, name, image),
          category:categories (id, name, color)
        )
      `)
      .in('tag_id', tagIds)
      .neq('question_id', questionId) // Exclude current question
      .eq('forum_questions.status', 'approved')
      .limit(limit * 3); // Get more, then dedupe

    if (error) {
      console.log('getRelatedQuestions error:', error);
      return { success: true, data: [] };
    }

    // 3. Dedupe and limit
    const uniqueQuestions = [];
    const seenIds = new Set();

    for (const item of data) {
      if (!seenIds.has(item.question_id) && uniqueQuestions.length < limit) {
        seenIds.add(item.question_id);
        uniqueQuestions.push(item.forum_questions);
      }
    }

    return { success: true, data: uniqueQuestions };
  } catch (error) {
    console.log('getRelatedQuestionsByTags error:', error);
    return { success: true, data: [] };
  }
};

/**
 * Get tag statistics
 */
export const getTagStats = async (tagId) => {
  try {
    const { data: tag, error } = await supabase
      .from('forum_tags')
      .select('id, name, slug, question_count')
      .eq('id', tagId)
      .single();

    if (error) {
      console.log('getTagStats error:', error);
      return { success: false, msg: 'Không thể tải thống kê' };
    }

    return { success: true, data: tag };
  } catch (error) {
    console.log('getTagStats error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Tính net_score mới sau khi vote
 * @param {number} currentScore - Score hiện tại
 * @param {number|null} oldVote - Vote cũ của user (1, -1, hoặc null)
 * @param {number} newVote - Vote mới (1 hoặc -1)
 * @param {string} action - 'created', 'updated', 'removed'
 * @returns {number} Net score mới
 */
export const calculateNewScore = (currentScore, oldVote, newVote, action) => {
  let delta = 0;

  switch (action) {
    case 'created':
      // Vote mới: +1 hoặc -1
      delta = newVote;
      break;
      
    case 'removed':
      // Xóa vote: -oldVote (reverse)
      delta = -oldVote;
      break;
      
    case 'updated':
      // Đổi vote: -oldVote + newVote
      delta = -oldVote + newVote;
      break;
      
    default:
      delta = 0;
  }
  
  return currentScore + delta;
};

/**
 * Get new user vote status after action
 * @param {number|null} oldVote - Vote cũ
 * @param {number} voteType - Vote type clicked (1 hoặc -1)
 * @param {string} action - 'created', 'updated', 'removed'
 * @returns {number|null} User vote mới
 */
export const getNewUserVote = (oldVote, voteType, action) => {
  if (action === 'removed') return null;
  if (action === 'created' || action === 'updated') return voteType;
  return oldVote;
};

/**
 * Save a question for the user (bookmark)
 */
export const saveQuestion = async (userId, questionId) => {
  try {
    const { data, error } = await supabase
      .from('saved_questions')
      .insert({ user_id: userId, question_id: questionId })
      .select()
      .single();

    if (error) {
      console.log('saveQuestion error:', error);
      return { success: false, msg: 'Không thể lưu câu hỏi' };
    }

    return { success: true, data };
  } catch (error) {
    console.log('saveQuestion error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Unsave a question (remove bookmark)
 */
export const unsaveQuestion = async (userId, questionId) => {
  try {
    const { error } = await supabase
      .from('saved_questions')
      .delete()
      .eq('user_id', userId)
      .eq('question_id', questionId);

    if (error) {
      console.log('unsaveQuestion error:', error);
      return { success: false, msg: 'Không thể bỏ lưu câu hỏi' };
    }

    return { success: true };
  } catch (error) {
    console.log('unsaveQuestion error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Check if a question is saved by the user
 */
export const isQuestionSaved = async (userId, questionId) => {
  try {
    const { data, error } = await supabase
      .from('saved_questions')
      .select('id')
      .eq('user_id', userId)
      .eq('question_id', questionId)
      .maybeSingle();

    if (error) {
      console.log('isQuestionSaved error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true, isSaved: !!data };
  } catch (error) {
    console.log('isQuestionSaved error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get all saved questions for a user
 */
export const getUserSavedQuestions = async (userId, limit = 20) => {
  try {
    const { data, error } = await supabase
      .from('saved_questions')
      .select(`
        *,
        question:forum_questions (
          *,
          user:users!forum_questions_user_id_fkey (id, name, image),
          category:categories (id, name, slug, color)
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.log('getUserSavedQuestions error:', error);
      return { success: false, msg: 'Không thể tải câu hỏi đã lưu' };
    }

    // Extract questions and load tags
    const questions = data.map(item => item.question).filter(q => q !== null);
    const questionsWithTags = await loadTagsForQuestions(questions);

    return { success: true, data: questionsWithTags };
  } catch (error) {
    console.log('getUserSavedQuestions error:', error);
    return { success: false, msg: error.message };
  }
};

