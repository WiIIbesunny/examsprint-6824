/**
 * ExamSprint - 期末冲刺助手
 * 主应用程序逻辑
 */

// 全局状态
let courses = [];
let currentCourseId = null;
let editingCourseId = null;

// DOM 元素
const totalProgress = document.getElementById('totalProgress');
const totalProgressBar = document.getElementById('totalProgressBar');
const completedPoints = document.getElementById('completedPoints');
const totalPoints = document.getElementById('totalPoints');
const nextExam = document.getElementById('nextExam');
const daysLeft = document.getElementById('daysLeft');
const dailyTarget = document.getElementById('dailyTarget');

const courseList = document.getElementById('courseList');
const addCourseBtn = document.getElementById('addCourseBtn');
const exportBtn = document.getElementById('exportBtn');
const importBtn = document.getElementById('importBtn');
const importFile = document.getElementById('importFile');

const courseDetail = document.getElementById('courseDetail');

const courseModal = document.getElementById('courseModal');
const modalTitle = document.getElementById('modalTitle');
const modalClose = document.getElementById('modalClose');
const courseName = document.getElementById('courseName');
const examDate = document.getElementById('examDate');
const priority = document.getElementById('priority');
const knowledgePoints = document.getElementById('knowledgePoints');
const saveCourseBtn = document.getElementById('saveCourseBtn');
const cancelCourseBtn = document.getElementById('cancelCourseBtn');

// 初始化
function init() {
    loadFromLocalStorage();
    setupEventListeners();
    updateDashboard();
    renderCourseList();
    
    if (courses.length > 0) {
        selectCourse(courses[0].id);
    }
}

// 事件监听
function setupEventListeners() {
    addCourseBtn.addEventListener('click', () => openModal());
    saveCourseBtn.addEventListener('click', saveCourse);
    cancelCourseBtn.addEventListener('click', closeModal);
    modalClose.addEventListener('click', closeModal);
    
    exportBtn.addEventListener('click', exportData);
    importBtn.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', importData);
}

// 计算总体统计
function calculateStats() {
    let totalPointsCount = 0;
    let completedPointsCount = 0;
    
    courses.forEach(course => {
        totalPointsCount += course.knowledgePoints.length;
        completedPointsCount += course.knowledgePoints.filter(p => p.completed).length;
    });
    
    const progressPercent = totalPointsCount > 0 
        ? Math.round((completedPointsCount / totalPointsCount) * 100) 
        : 0;
    
    return {
        totalPointsCount,
        completedPointsCount,
        progressPercent
    };
}

// 获取最近考试
function getNextExam() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const upcomingExams = courses
        .filter(c => new Date(c.examDate) >= today)
        .sort((a, b) => new Date(a.examDate) - new Date(b.examDate));
    
    return upcomingExams.length > 0 ? upcomingExams[0] : null;
}

// 计算每日目标
function calculateDailyTarget() {
    const nextExamCourse = getNextExam();
    if (!nextExamCourse) return null;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const examDay = new Date(nextExamCourse.examDate);
    const daysRemaining = Math.ceil((examDay - today) / (1000 * 60 * 60 * 24));
    
    if (daysRemaining <= 0) return null;
    
    const remaining = courses.reduce((sum, course) => {
        return sum + course.knowledgePoints.filter(p => !p.completed).length;
    }, 0);
    
    const perDay = Math.ceil(remaining / daysRemaining);
    return { perDay, daysRemaining };
}

// 更新仪表盘
function updateDashboard() {
    const stats = calculateStats();
    
    totalProgress.textContent = `${stats.progressPercent}%`;
    totalProgressBar.style.width = `${stats.progressPercent}%`;
    completedPoints.textContent = stats.completedPointsCount;
    totalPoints.textContent = stats.totalPointsCount;
    
    const nextExamCourse = getNextExam();
    if (nextExamCourse) {
        nextExam.textContent = nextExamCourse.name;
        
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const examDay = new Date(nextExamCourse.examDate);
        const days = Math.ceil((examDay - today) / (1000 * 60 * 60 * 24));
        
        if (days === 0) {
            daysLeft.textContent = '今天考试！';
        } else if (days === 1) {
            daysLeft.textContent = '明天考试！';
        } else if (days > 0) {
            daysLeft.textContent = `还有 ${days} 天`;
        } else {
            daysLeft.textContent = '已结束';
        }
    } else {
        nextExam.textContent = '未设置';
        daysLeft.textContent = '';
    }
    
    const target = calculateDailyTarget();
    if (target) {
        dailyTarget.textContent = `${target.perDay} 个/天`;
    } else {
        dailyTarget.textContent = '-';
    }
}

// 渲染课程列表
function renderCourseList() {
    if (courses.length === 0) {
        courseList.innerHTML = `
            <div class="empty-state">
                <p>暂无课程</p>
                <p class="hint">点击上方按钮添加课程</p>
            </div>
        `;
        return;
    }
    
    // 按考试时间排序
    const sortedCourses = [...courses].sort((a, b) => {
        return new Date(a.examDate) - new Date(b.examDate);
    });
    
    courseList.innerHTML = sortedCourses.map(course => {
        const completed = course.knowledgePoints.filter(p => p.completed).length;
        const total = course.knowledgePoints.length;
        const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
        
        const examDay = new Date(course.examDate);
        const dateStr = examDay.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
        
        return `
            <div class="course-item priority-${course.priority} ${course.id === currentCourseId ? 'active' : ''}" 
                 data-id="${course.id}" onclick="selectCourse('${course.id}')">
                <div class="course-name">${course.name}</div>
                <div class="course-meta">考试日期：${dateStr}</div>
                <div class="course-progress">
                    <span>${completed}/${total}</span>
                    <div class="course-progress-bar">
                        <div class="course-progress-fill" style="width: ${percent}%"></div>
                    </div>
                    <span>${percent}%</span>
                </div>
            </div>
        `;
    }).join('');
}

// 选择课程
function selectCourse(id) {
    currentCourseId = id;
    renderCourseList();
    renderCourseDetail();
}

// 渲染课程详情
function renderCourseDetail() {
    const course = courses.find(c => c.id === currentCourseId);
    if (!course) {
        courseDetail.innerHTML = `
            <div class="empty-detail">
                <h2>欢迎使用 ExamSprint</h2>
                <p>添加课程开始规划你的期末复习</p>
                <ul>
                    <li>✅ 管理多门课程知识点</li>
                    <li>✅ 实时查看复习进度</li>
                    <li>✅ 考试倒计时提醒</li>
                    <li>✅ 智能每日任务规划</li>
                </ul>
            </div>
        `;
        return;
    }
    
    const completed = course.knowledgePoints.filter(p => p.completed).length;
    const total = course.knowledgePoints.length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    
    const examDay = new Date(course.examDate);
    const dateStr = examDay.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.ceil((examDay - today) / (1000 * 60 * 60 * 24));
    
    const priorityText = {
        high: '高优先级',
        medium: '中等优先级',
        low: '低优先级'
    };
    
    courseDetail.innerHTML = `
        <div class="course-detail-header">
            <h2 class="course-title">${course.name}</h2>
            <div class="course-actions">
                <button class="edit-btn" onclick="editCourse('${course.id}')">编辑</button>
                <button class="delete-btn" onclick="deleteCourse('${course.id}')">删除</button>
            </div>
        </div>
        
        <div class="course-info">
            <div class="info-item">
                <div class="info-label">考试日期</div>
                <div class="info-value">${dateStr}</div>
            </div>
            <div class="info-item">
                <div class="info-label">剩余天数</div>
                <div class="info-value">${days > 0 ? days + ' 天' : days === 0 ? '今天' : '已结束'}</div>
            </div>
            <div class="info-item">
                <div class="info-label">优先级</div>
                <div class="info-value">${priorityText[course.priority]}</div>
            </div>
        </div>
        
        <div class="knowledge-points">
            <div class="section-header">
                <h3>知识点清单（${completed}/${total}）</h3>
                <div class="batch-actions">
                    <button class="batch-btn" onclick="markAllDone('${course.id}')">全部完成</button>
                    <button class="batch-btn" onclick="markAllTodo('${course.id}')">全部重置</button>
                </div>
            </div>
            
            <div class="knowledge-list">
                ${course.knowledgePoints.map((point, index) => `
                    <div class="knowledge-item ${point.completed ? 'completed' : ''}">
                        <input type="checkbox" class="knowledge-checkbox" 
                               ${point.completed ? 'checked' : ''}
                               onchange="toggleKnowledge('${course.id}', ${index})">
                        <span class="knowledge-text">${point.text}</span>
                        <span class="knowledge-status ${point.completed ? 'status-done' : 'status-todo'}">
                            ${point.completed ? '已掌握' : '待复习'}
                        </span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

// 切换知识点状态
function toggleKnowledge(courseId, index) {
    const course = courses.find(c => c.id === courseId);
    if (course) {
        course.knowledgePoints[index].completed = !course.knowledgePoints[index].completed;
        saveToLocalStorage();
        updateDashboard();
        renderCourseList();
        renderCourseDetail();
    }
}

// 全部标记为完成
function markAllDone(courseId) {
    const course = courses.find(c => c.id === courseId);
    if (course) {
        course.knowledgePoints.forEach(p => p.completed = true);
        saveToLocalStorage();
        updateDashboard();
        renderCourseList();
        renderCourseDetail();
    }
}

// 全部重置
function markAllTodo(courseId) {
    const course = courses.find(c => c.id === courseId);
    if (course) {
        course.knowledgePoints.forEach(p => p.completed = false);
        saveToLocalStorage();
        updateDashboard();
        renderCourseList();
        renderCourseDetail();
    }
}

// 打开模态框
function openModal(courseId = null) {
    editingCourseId = courseId;
    
    if (courseId) {
        const course = courses.find(c => c.id === courseId);
        if (course) {
            modalTitle.textContent = '编辑课程';
            courseName.value = course.name;
            examDate.value = course.examDate;
            priority.value = course.priority;
            knowledgePoints.value = course.knowledgePoints.map(p => p.text).join('\n');
        }
    } else {
        modalTitle.textContent = '添加课程';
        courseName.value = '';
        examDate.value = '';
        priority.value = 'medium';
        knowledgePoints.value = '';
    }
    
    courseModal.style.display = 'flex';
}

// 关闭模态框
function closeModal() {
    courseModal.style.display = 'none';
    editingCourseId = null;
}

// 保存课程
function saveCourse() {
    const name = courseName.value.trim();
    const date = examDate.value;
    const pri = priority.value;
    const pointsText = knowledgePoints.value.trim();
    
    if (!name || !date || !pointsText) {
        alert('请填写完整信息');
        return;
    }
    
    const points = pointsText.split('\n')
        .map(text => text.trim())
        .filter(text => text)
        .map(text => ({ text, completed: false }));
    
    if (points.length === 0) {
        alert('请至少添加一个知识点');
        return;
    }
    
    if (editingCourseId) {
        // 编辑
        const course = courses.find(c => c.id === editingCourseId);
        if (course) {
            // 保留原有完成状态
            const oldPoints = new Map(course.knowledgePoints.map(p => [p.text, p.completed]));
            
            course.name = name;
            course.examDate = date;
            course.priority = pri;
            course.knowledgePoints = points.map(p => ({
                text: p.text,
                completed: oldPoints.get(p.text) || false
            }));
        }
    } else {
        // 新增
        courses.push({
            id: Date.now().toString(),
            name,
            examDate: date,
            priority: pri,
            knowledgePoints: points
        });
    }
    
    closeModal();
    saveToLocalStorage();
    updateDashboard();
    renderCourseList();
    
    if (!editingCourseId && courses.length === 1) {
        selectCourse(courses[0].id);
    } else if (editingCourseId) {
        renderCourseDetail();
    }
}

// 编辑课程
function editCourse(id) {
    openModal(id);
}

// 删除课程
function deleteCourse(id) {
    if (confirm('确定删除这门课程吗？')) {
        courses = courses.filter(c => c.id !== id);
        
        if (currentCourseId === id) {
            currentCourseId = courses.length > 0 ? courses[0].id : null;
        }
        
        saveToLocalStorage();
        updateDashboard();
        renderCourseList();
        renderCourseDetail();
    }
}

// 导出数据
function exportData() {
    if (courses.length === 0) {
        alert('暂无数据可导出');
        return;
    }
    
    const data = {
        version: '1.0.0',
        exportDate: new Date().toISOString(),
        courses
    };
    
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `exam-sprint-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// 导入数据
function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const data = JSON.parse(event.target.result);
            
            if (data.courses && Array.isArray(data.courses)) {
                if (confirm('导入将覆盖当前数据，是否继续？')) {
                    courses = data.courses;
                    currentCourseId = courses.length > 0 ? courses[0].id : null;
                    
                    saveToLocalStorage();
                    updateDashboard();
                    renderCourseList();
                    renderCourseDetail();
                    
                    alert('导入成功');
                }
            } else {
                alert('文件格式错误');
            }
        } catch (err) {
            alert('导入失败：' + err.message);
        }
    };
    reader.readAsText(file);
    
    // 清空文件输入
    importFile.value = '';
}

// 本地存储
function saveToLocalStorage() {
    localStorage.setItem('examsprint_courses', JSON.stringify(courses));
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('examsprint_courses');
    if (saved) {
        try {
            courses = JSON.parse(saved);
            currentCourseId = courses.length > 0 ? courses[0].id : null;
        } catch (err) {
            console.error('加载数据失败', err);
        }
    }
}

// 启动应用
init();
