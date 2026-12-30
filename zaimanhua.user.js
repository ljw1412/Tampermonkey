// ==UserScript==
// @name         再漫画 - 增加索引页
// @namespace    http://tampermonkey.net/
// @version      2026-12-30
// @description  给再漫画增加索引页面。
// @author       huomangrandian
// @match        https://manhua.zaimanhua.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=zaimanhua.com
// @require      https://unpkg.com/vue@3/dist/vue.global.prod.js
// @grant        unsafeWindow
// @grant        GM_addStyle
// @grant        GM_deleteValue
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// ==/UserScript==

/* global Vue */
const { ref, reactive, computed, watch } = Vue
const isShowIndex = ref(false)
let toggleIndexContent = (isShow) => {}

async function fetchAppApi(api, data = {}) {
  let serach = Object.keys(data)
    .map((key) => `${key}=${data[key]}`)
    .join('&')
  if (serach) serach = '?' + serach
  const resp = await fetch(`https://v4api.zaimanhua.com/${api}${serach}`)
  if (resp.status === 200) {
    const { errno, errmsg, data } = await resp.json()
    if (errno) throw new Error(errmsg || '请求错误')
    return data
  }
}

function addIndexNav() {
  const navEl = document.querySelector('.topTheme_nav_inl')
  if (!navEl) return false
  const indexLi = document.createElement('li')
  const indexA = document.createElement('a')
  indexA.href = 'javascript:void(0);'
  indexA.classList.add('tabnav', 'tabnav-index')
  indexA.innerText = '分类索引'
  let oldNav
  indexA.addEventListener('click', (e) => {
    isShowIndex.value = !isShowIndex.value
    indexA.innerText = isShowIndex.value ? '退出索引' : '分类索引'
    if (isShowIndex.value) {
      indexA.classList.add('active')
      oldNav = navEl.querySelector('li > a.active:not(.tabnav-index)')
      if (oldNav) oldNav.classList.remove('active')
    } else {
      indexA.classList.remove('active')
      if (oldNav) oldNav.classList.add('active')
    }
    toggleIndexContent(isShowIndex.value)
  })
  indexLi.appendChild(indexA)
  navEl.appendChild(indexLi)
  return true
}

async function tryAddIndexNav(maxTry = 10) {
  return new Promise((resolve, reject) => {
    let i = 0
    let timer = setInterval(() => {
      const success = addIndexNav()
      i++
      if (i >= maxTry || success) {
        clearInterval(timer)
        return resolve(success)
      }
    }, 100)
  })
}

function addIndexContent() {
  const footEl = document.querySelector('.foot')
  if (!footEl) return false
  const { createApp } = Vue
  // 创建容器
  const container = document.createElement('div')
  container.id = 'vue-manga-index'
  // 创建Vue应用挂载容器并将实例暴露在window
  const app = createApp({
    template: `<div v-if="isShowIndex" class="wrap zmh-index-content">
  <div class="zmh-index-filter">
    <div v-for="(group,idx) of filterList" class="zmh-index-filter_group">
      <div class="zmh-index-filter_label">{{ group.title }}</div>
      <div class="zmh-index-filter_items">
        <div v-for="item of group.list || []" class="zmh-index-filter_option" :class="{'active': selectedFilter[group.key] === item.tagId }" :data-tag-id="item.tagId" @click="handleFilterSelect(group, item)">{{ item.tagName }}</div>
      </div>
    </div>
  </div>
  <div v-if="isLoading" class="zmh-index-loading">
    正在加载中……
  </div>
  <div v-else-if="isError" class="zmh-index-error">
    加载错误 <span @click="loadList()">重试</span>
  </div>
  <div v-else class="zmh-index-container">
    <div v-for="item of list" class="zmh-comic-item">
      <div class="zmh-comic-cover" :title="item.name">
        <a :href="'https://manhua.zaimanhua.com/details/' + item.id" target="_blank">
          <img :src="item.cover" width="100%" height="100%"/>
        </a>
      </div>
      <div class="zmh-comic-info">
        <div class="zmh-comic-title">
          <a :href="'https://manhua.zaimanhua.com/details/' + item.id" target="_blank" :title="item.name">{{ item.name }}</a>
        </div>
        <div class="zmh-comic-author">{{ item.authors }}</div>
      </div>
    </div>
  </div>
  <div v-if="page.total" class="zmh-pagination">
    <div class="zmh-pagination-total">每页 {{pageSize}} 部 / 共 {{page.total}} 部</div>

    <div class="zmh-pagination-item page-arrow" :class="{ disabled: page.index <= 1 }" @click="handleSwitchPageClick(page.index - 1)">←</div>
    <div class="zmh-pagination-item page-number">
      <span>{{page.index}}</span> / <span>{{ maxPage }}</span>
    </div>
    <div class="zmh-pagination-item page-arrow" :class="{ disabled: page.index >= maxPage }" @click="handleSwitchPageClick(page.index + 1)">→</div>

    <div class="zmh-pagination-jump">
      前往
      <input maxlength="4" :value="page.input" @input="event => page.input = event.target.value" @keydown.enter="handleJumpEnter" />
      页
    </div>
  </div>
</div>`,
    setup() {
      return { isShowIndex }
    },
    data() {
      return {
        FILTER_ID_MAP: {
          1: 'theme',
          4: 'zone',
          5: 'status',
          6: 'cate',
          9999: 'sortType'
        },
        filterList: [],
        selectedFilter: { sortType: 1, theme: 0, cate: 0, status: 0, zone: 0 },
        isLoading: false,
        isError: false,
        isDoubleLoad: true,
        page: { index: 1, size: 18, total: 0, input: '1' },
        list: []
      }
    },
    computed: {
      pageSize() {
        return this.page.size * (this.isDoubleLoad ? 2 : 1)
      },

      maxPage() {
        return Math.ceil(this.page.total / this.pageSize)
      }
    },
    methods: {
      async loadClassify() {
        const { classifyList = [] } = await fetchAppApi(
          'app/v1/comic/filter/classify'
        )
        if (classifyList.length) {
          classifyList.push({
            id: 9999,
            title: '排序',
            list: [
              { tagId: 1, tagName: '更新排序' },
              { tagId: 2, tagName: '人气排序' }
            ]
          })
        }
        classifyList.forEach((group) => {
          group.key = this.FILTER_ID_MAP[group.id]
          if (group.key) {
            this.selectedFilter[group.key] = group.list[0]?.tagId ?? 0
          }
        })
        this.filterList = classifyList
        console.log('[再漫画索引页] 获取筛选项', this.filterList)
        console.log('[再漫画索引页] 初始化当前筛选项', this.selectedFilter)
        this.reloadList()
      },

      async fetchList(page = 1) {
        const params = { page, ...this.selectedFilter }
        return fetchAppApi('app/v1/comic/filter/list', params)
      },

      async fetchListDouble(page = 1) {
        const [data, data2] = await Promise.all([
          this.fetchList(page * 2 - 1),
          this.fetchList(page * 2)
        ])
        return {
          comicList: [].concat(data?.comicList, data2?.comicList),
          totalNum: data.totalNum
        }
      },

      async loadList() {
        this.isLoading = true
        this.isError = false
        try {
          const fecthFn = this.isDoubleLoad
            ? this.fetchListDouble
            : this.fetchList
          const { comicList = [], totalNum = 0 } = await fecthFn(
            this.page.index
          )
          this.list = comicList
          this.page.total = totalNum
          console.log(
            `[再漫画索引页] 获取漫画列表(共${totalNum}部)\n=> [Page${this.page.index}]`,
            comicList
          )
        } catch (error) {
          console.error('[再漫画索引页] 获取漫画列表', error)
          this.isError = true
        }
        this.isLoading = false
      },

      reloadList() {
        this.page.index = 1
        this.loadList()
      },

      handleFilterSelect(group, item) {
        if (this.selectedFilter[group.key] === item.tagId) return
        this.selectedFilter[group.key] = item.tagId
        console.log('[再漫画索引页] 筛选项切换', this.selectedFilter)
        this.reloadList()
      },

      switchPage(p) {
        p = Math.max(1, Math.min(p, this.maxPage))
        this.page.index = p
        console.log('[再漫画索引页] 页码切换', p)
        this.loadList()
        document.querySelector('.zmh-index-container')?.scrollIntoView()
      },

      handleSwitchPageClick(p) {
        if (p < 1 || p > this.maxPage) return
        this.switchPage(p)
      },

      handleJumpEnter() {
        if (!this.page.input.trim()) return
        const p = parseInt(this.page.input)
        if (Number.isNaN(p)) {
          this.page.input = this.page.index + ''
          return
        }
        this.switchPage(p)
      }
    },
    watch: {
      isShowIndex(isShow) {
        if (!this.filterList.length) {
          this.loadClassify()
        }
      },
      'page.index'(index) {
        this.page.input = index
      }
    }
  })
  const $vm = app.mount(container)
  window.$vm_index = $vm._
  footEl.before(container)
  let oChildren = []
  toggleIndexContent = (isShow) => {
    const contentChildren = Array.from(footEl.parentElement.children).filter(
      (el) => el.nodeName === 'DIV' && el.id !== 'vue-manga-index'
    )
    oChildren = contentChildren.filter(
      (el) =>
        !el.classList.contains('foot') && !el.classList.contains('topTheme')
    )
    oChildren.forEach((el) => {
      el.style.display = isShow ? 'none' : ''
    })
  }
  return true
}

;(async function () {
  'use strict'
  const isNavAdded = await tryAddIndexNav()
  console.log(`[再漫画索引页] 添加索引页导航 ${isNavAdded ? '✓' : '✗'}`)

  if (isNavAdded) {
    GM_addStyle(INDEX_STYLES)
    console.log(`[再漫画索引页] 添加样式 ✓`)
    const isContentAdded = addIndexContent()
    console.log(`[再漫画索引页] 添加索引内容 ${isContentAdded ? '✓' : '✗'}`)
  }
})()

const INDEX_STYLES = `
.tabnav-index { color: #083053; }
.tabnav-index.active,.tabnav-index:hover { background: #fbeadb!important; color: #083053!important; font-weight: 700; }
#vue-manga-index {
  font: initial;
  line-height: 1.25;
}
.zmh-index-content {
}
.zmh-index-filter {
  margin: 8px;
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 8px;
  font-size: 14px;
}
.zmh-index-filter * {
  font-size: 14px;
}
.zmh-index-filter_group {
  display: grid;
  grid-template-columns: 50px minmax(0, 1fr);
  column-gap: 16px;
  align-items: start;
}
.zmh-index-filter_group + .zmh-index-filter_group {
  margin-top: 12px;
}
.zmh-index-filter_label {
  justify-self: end;
  padding: 2px 0;
  color: #000;
}
.zmh-index-filter_items {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
}
.zmh-index-filter_option {
  cursor: pointer;
  padding: 2px;
  color: #0187c5;
}
.zmh-index-filter_option.active {
  color: #fff;
  font-weight: bold;
  background-color: #0187c5;
}
.zmh-index-loading, .zmh-index-error {
  padding: 48px 0;
  font-size: 16px;
  text-align: center;
}
.zmh-index-error span {
  cursor: pointer;
  color: #0187c5;
}
.zmh-index-container{
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  column-gap: 16px;
  row-gap: 16px;
  padding: 12px;
}
.zmh-index-container * {
  font-size: 14px;
}
.zmh-comic-item {

}
.zmh-comic-cover {
  position: relative;
  padding-bottom: 133%;
  border: solid 1px #ccc;
  overflow: hidden;
}
.zmh-comic-cover:hover {
  border-color: #0187c5;
}
.zmh-comic-cover img {
  position: absolute;
  object-fit: cover;
  padding: 1px;
  width: 100%;
  height: 100%;
  transition: all 0.3s ease;
}
.zmh-comic-cover:hover img {
  transform: scale(1.1);
}
.zmh-comic-info {
  padding: 4px 0;
}
.zmh-comic-title {
  margin-bottom: 2px;
  display: -webkit-box;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.zmh-comic-author {
  font-size: 13px;
}
.zmh-pagination {
  position: relative;
  padding: 12px 0;
  display: flex;
  justify-content: center;
  gap: 8px;
  user-select: none;
}
.zmh-pagination-total {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  font-size: 14px;
}
.zmh-pagination-item {
  display: inline-flex;
  justify-content: center;
  align-items: center;
}
.zmh-pagination-item.page-arrow {
  width: 30px;
  height: 30px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
}
.zmh-pagination-item.page-arrow:not(.disabled):hover{
  color: #0187c5;
  border-color: #0187c5;
}
.zmh-pagination-item.page-arrow.disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.zmh-pagination-item.page-number {
  font-size: 16px;
  line-height: 1 ;
}
.zmh-pagination-item.page-number > span {
  min-width: 48px;
  text-align: center;
}
.zmh-pagination-jump {
  position: absolute;
  top: 50%;
  right: 12px;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  font-size: 14px;
}
.zmh-pagination-jump > input {
  margin: 0 4px;
  padding: 2px;
  width: 40px;
  font-size: 14px;
  line-height: 1;
  text-align: center;
  border: 1px solid #ccc;
}
`
