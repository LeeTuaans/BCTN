import { Edit2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import Button from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import Input from '../components/ui/Input'
import {
  createCategory,
  createFaculty,
  createTag,
  deleteCategory,
  deleteFaculty,
  deleteTag,
  getAllCategories,
  getAllFaculties,
  getAllTags,
  updateCategory,
  updateFaculty,
  updateTag
} from '../services/categoryService'

export default function Categories() {
  const [activeTab, setActiveTab] = useState('categories')
  const [categories, setCategories] = useState([])
  const [tags, setTags] = useState([])
  const [faculties, setFaculties] = useState([])
  const [loading, setLoading] = useState(true)

  // Create/Edit dialog
  const [showDialog, setShowDialog] = useState(false)
  const [dialogMode, setDialogMode] = useState('create') // 'create' or 'edit'
  const [currentItem, setCurrentItem] = useState(null)
  const [formData, setFormData] = useState({ name: '', description: '', color: '#3B82F6', faculty_id: '' })

  const loadData = async () => {
    setLoading(true)
    const [categoriesData, tagsData, facultiesData] = await Promise.all([
      getAllCategories(),
      getAllTags(),
      getAllFaculties()
    ])
    setCategories(categoriesData)
    setTags(tagsData)
    setFaculties(facultiesData)
    setLoading(false)
  }

  useEffect(() => {
     // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
     
  }, [])

  const openCreateDialog = () => {
    setDialogMode('create')
    setCurrentItem(null)
    setFormData({
      name: '',
      description: '',
      color: '#3B82F6',
      faculty_id: activeTab === 'categories' ? (faculties[0]?.id || '') : ''
    })
    setShowDialog(true)
  }

  const openEditDialog = (item) => {
    setDialogMode('edit')
    setCurrentItem(item)
    setFormData({
      name: item.name || '',
      description: item.description || '',
      color: item.color || '#3B82F6',
      faculty_id: item.faculty_id || ''
    })
    setShowDialog(true)
  }

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      alert('Vui lòng nhập tên!')
      return
    }

    let result
    const data = { ...formData }

    if (activeTab === 'categories') {
      if (!data.faculty_id) {
        alert('Vui lòng chọn Khoa/Ngành cho category này!')
        return
      }
      if (dialogMode === 'create') {
        result = await createCategory({ ...data, faculty_id: Number(data.faculty_id) })
      } else {
        result = await updateCategory(currentItem.id, { ...data, faculty_id: Number(data.faculty_id) })
      }
      if (result.success) {
        const newData = await getAllCategories()
        setCategories(newData)
      }
    } else if (activeTab === 'tags') {
      const tagPayload = {
        ...data,
        faculty_id: data.faculty_id ? Number(data.faculty_id) : null
      }
      if (dialogMode === 'create') {
        result = await createTag(tagPayload)
      } else {
        result = await updateTag(currentItem.id, tagPayload)
      }
      if (result.success) {
        const newData = await getAllTags()
        setTags(newData)
      }
    } else if (activeTab === 'faculties') {
      if (dialogMode === 'create') {
        result = await createFaculty(data)
      } else {
        result = await updateFaculty(currentItem.id, data)
      }
      if (result.success) {
        const newData = await getAllFaculties()
        setFaculties(newData)
      }
    }

    if (result.success) {
      setShowDialog(false)
      alert(dialogMode === 'create' ? 'Đã tạo thành công!' : 'Đã cập nhật thành công!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleDelete = async (item) => {
    const itemName = activeTab === 'categories' ? 'category' : 
                     activeTab === 'tags' ? 'tag' : 'faculty'
    
    if (!confirm(`Bạn có chắc muốn xóa ${itemName} "${item.name}"?`)) return

    let result
    if (activeTab === 'categories') {
      result = await deleteCategory(item.id)
      if (result.success) {
        setCategories(categories.filter(c => c.id !== item.id))
      }
    } else if (activeTab === 'tags') {
      result = await deleteTag(item.id)
      if (result.success) {
        setTags(tags.filter(t => t.id !== item.id))
      }
    } else if (activeTab === 'faculties') {
      result = await deleteFaculty(item.id)
      if (result.success) {
        setFaculties(faculties.filter(f => f.id !== item.id))
      }
    }

    if (result.success) {
      alert('Đã xóa thành công!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  if (loading) {
    return <div className="p-8">Đang tải...</div>
  }

  const isCategoryTab = activeTab === 'categories'
  const isTagTab = activeTab === 'tags'
  const showFacultySelector = isCategoryTab || isTagTab

  const currentData = isCategoryTab ? categories :
                      isTagTab ? tags : faculties

  const getDialogTitle = () => {
    const type = activeTab === 'categories' ? 'Category' :
                 activeTab === 'tags' ? 'Tag' : 'Faculty'
    return dialogMode === 'create' ? `Tạo ${type}` : `Chỉnh sửa ${type}`
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Quản lý diễn đàn</h1>
          <p className="text-gray-600 mt-1">Chủ đề, Tags và Khoa</p>
        </div>
        <Button onClick={openCreateDialog} className="gap-2">
          <Plus className="h-4 w-4" />
          Tạo mới
        </Button>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex gap-8">
          <button
            onClick={() => setActiveTab('categories')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'categories'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Chủ đề ({categories.length})
          </button>
          <button
            onClick={() => setActiveTab('tags')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'tags'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Tags ({tags.length})
          </button>
          <button
            onClick={() => setActiveTab('faculties')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'faculties'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Khoa ({faculties.length})
          </button>
        </nav>
      </div>

      {/* Items Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {currentData.length === 0 ? (
          <Card className="md:col-span-2 lg:col-span-3">
            <CardContent className="p-8 text-center">
              <p className="text-gray-500">Chưa có dữ liệu</p>
            </CardContent>
          </Card>
        ) : (
          currentData.map((item) => {
            const showDescription = Boolean(item.description)
            const showFacultyInfo = (isCategoryTab || isTagTab) && item.faculty?.name

            return (
              <Card key={item.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    {item.color && (
                      <div
                        className="w-4 h-4 rounded"
                        style={{ backgroundColor: item.color }}
                      />
                    )}
                    <CardTitle className="text-lg">{item.name}</CardTitle>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditDialog(item)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(item)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              {(showDescription || showFacultyInfo) && (
                <CardContent>
                  {showDescription && (
                    <p className="text-sm text-gray-600 mb-2">{item.description}</p>
                  )}
                  {showFacultyInfo && (
                    <p className="text-xs text-gray-500">Thuộc khoa: {item.faculty.name}</p>
                  )}
                </CardContent>
              )}
            </Card>
            )
          })
        )}
      </div>

      {/* Create/Edit Dialog */}
      {showDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              {getDialogTitle()}
            </h3>

            <div className="space-y-4">
              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tên <span className="text-red-500">*</span>
                </label>
                <Input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Nhập tên..."
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mô tả
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows="3"
                  placeholder="Nhập mô tả (tùy chọn)..."
                />
              </div>

              {/* Faculty selector for categories and tags */}
              {showFacultySelector && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Thuộc khoa / ngành {isCategoryTab ? (
                      <span className="text-red-500">*</span>
                    ) : (
                      <span className="text-xs text-gray-500">(tùy chọn)</span>
                    )}
                  </label>
                  {faculties.length === 0 ? (
                    <p className={`text-sm ${isCategoryTab ? 'text-red-600' : 'text-gray-500'}`}>
                      Chưa có dữ liệu khoa, vui lòng tạo Faculty trước.
                    </p>
                  ) : (
                    <select
                      value={formData.faculty_id || ''}
                      onChange={(e) => setFormData({ ...formData, faculty_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">{isCategoryTab ? '-- Chọn khoa --' : '-- Chọn khoa (tùy chọn) --'}</option>
                      {faculties.map((faculty) => (
                        <option key={faculty.id} value={faculty.id}>
                          {faculty.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Color (for categories/tags) */}
              {(isCategoryTab || isTagTab) && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Màu sắc
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      className="h-10 w-20 rounded border border-gray-300 cursor-pointer"
                    />
                    <Input
                      type="text"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      placeholder="#3B82F6"
                      className="flex-1"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <Button onClick={handleSubmit} className="flex-1">
                {dialogMode === 'create' ? 'Tạo' : 'Lưu'}
              </Button>
              <Button
                onClick={() => setShowDialog(false)}
                variant="outline"
                className="flex-1"
              >
                Hủy
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}