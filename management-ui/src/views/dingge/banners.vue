<template>
  <main class="banner-page">
    <el-card shadow="never" class="banner-card">
      <template #header><strong>首页轮播图</strong></template>
      <div class="upload-row">
        <el-input v-model="title" placeholder="图片标题" maxlength="80" :disabled="busy" />
        <el-upload :show-file-list="false" :auto-upload="false" accept="image/jpeg,image/png,image/webp" :disabled="busy" :on-change="selectFile">
          <el-button type="primary" :loading="busy">{{ busy ? '上传中' : '选择图片' }}</el-button>
        </el-upload>
      </div>
      <div v-loading="loading" class="banner-list">
        <div v-for="item in items" :key="item.id" class="banner-item">
          <el-image class="banner-image" :src="'/business-api/catalog/banners/' + item.id + '/image'" :preview-src-list="items.map(b => '/business-api/catalog/banners/' + b.id + '/image')" :initial-index="items.findIndex(b => b.id === item.id)" preview-teleported hide-on-click-modal fit="cover" />
          <div class="banner-info"><span>{{ item.title }}</span><el-button type="danger" plain :loading="deleting === item.id" @click="remove(item)">删除</el-button></div>
        </div>
        <el-empty v-if="!loading && !items.length" description="暂无轮播图，请选择图片上传" />
      </div>
    </el-card>
  </main>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { getToken } from '@/utils/auth'
import { ElMessage, ElMessageBox } from 'element-plus'
const title = ref(''), busy = ref(false), items = ref([]), loading = ref(false), deleting = ref(null)
async function load() {
  loading.value = true
  try {
    const response = await fetch('/business-api/admin/banners', { headers: { Authorization: 'Bearer ' + getToken() } })
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || '读取失败')
    items.value = result.items
  } catch (error) { ElMessage.error(error.message || '读取失败') }
  finally { loading.value = false }
}
onMounted(load)
async function remove(item) {
  try { await ElMessageBox.confirm('删除后小程序将不再显示这张轮播图，确定删除？', '删除轮播图', { type: 'warning' }) } catch (_) { return }
  deleting.value = item.id
  try {
    const response = await fetch('/business-api/admin/banners/' + item.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + getToken() } })
    if (!response.ok) { const result = await response.json(); throw new Error(result.message || '删除失败') }
    await load()
    ElMessage.success('已删除')
  } catch (error) { ElMessage.error(error.message || '删除失败') }
  finally { deleting.value = null }
}
async function selectFile(uploadFile) {
  const file = uploadFile.raw
  if (!file || busy.value) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { ElMessage.error('请选择JPG、PNG或WebP图片'); return }
  if (file.size > 4 * 1024 * 1024) { ElMessage.error('图片不能超过4MB'); return }
  busy.value = true
  try {
    const image = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('图片读取失败')); reader.readAsDataURL(file) })
    const response = await fetch('/business-api/admin/banners', { method: 'POST', headers: { Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title.value.trim() || file.name.slice(0, 80), image }) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || '上传失败')
    await load()
    title.value = ''
    ElMessage.success('轮播图已上传并上架')
  } catch (error) { ElMessage.error(error.message || '上传失败，请重试') }
  finally { busy.value = false }
}
</script>
<style scoped>
.banner-page { width:100%; box-sizing:border-box; padding:20px; }
.banner-card { width:100%; }
.upload-row { display:flex; align-items:center; flex-wrap:wrap; gap:16px; }
.upload-row .el-input { width:360px; max-width:100%; }
.banner-list { margin-top:24px; display:flex; flex-wrap:wrap; gap:20px; min-height:100px; }
.banner-item { width:200px; max-width:100%; border:1px solid #ebeef5; border-radius:6px; overflow:hidden; }
.banner-image { display:block; width:100%; height:100px; background:#f7f8fa; cursor:zoom-in; }
.banner-info { padding:10px; display:flex; align-items:center; justify-content:space-between; gap:12px; }
.banner-info span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.banner-list .el-empty { width:100%; }
</style>
