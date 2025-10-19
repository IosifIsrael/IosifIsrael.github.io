document.addEventListener('DOMContentLoaded', () => {

    // --- CONFIGURACIÓN Y CONSTANTES ---
    const PASSWORDS = { teacher: 'maestros', student: 'alumnos', admin: 'admin' };
    const EXPIRATION_DAYS = 6;
    const MAX_TASKS_PER_DAY = 7;
    const courses = ['1ro A', '1ro B', '2do A', '2do B', '3ro A', '3ro B', '4to A', '4to B', '5to', '6to'];
    let currentDate = new Date();
    let currentDayKey = null;
    let currentTaskId = null;

    // --- DATOS DE LA APLICACIÓN (Desde localStorage) ---
    let events = JSON.parse(localStorage.getItem('cwiCalendarEvents')) || {};
    let completedTasks = JSON.parse(localStorage.getItem('cwiCompletedTasks')) || {};
    let pdfFiles = JSON.parse(localStorage.getItem('cwiPdfFiles')) || [];

    // --- SELECTORES DEL DOM ---
    const sidebar = document.getElementById('sidebar');
    const content = document.getElementById('content');
    const loginModal = document.getElementById('login-modal');
    const eventModal = document.getElementById('event-modal');
    const pdfUploadInput = document.getElementById('pdf-upload');

    // --- INICIALIZACIÓN ---
    function initializeApp() {
        populateCourseMenu();
        createCalendars();
        addEventListeners();
        showSection('inicio');
        updateUIForUserRole();
    }

    // --- LÓGICA DE UI Y NAVEGACIÓN ---
    function populateCourseMenu() {
        const courseSubmenu = document.getElementById('cursosSubmenu');
        courseSubmenu.innerHTML = '';
        courses.forEach(course => {
            const courseId = `curso-${course.replace(/\s+/g, '-')}`;
            courseSubmenu.innerHTML += `<li><a href="#" class="nav-link" data-target="${courseId}">${course} de Secundaria</a></li>`;
        });
    }

    function updateUIForUserRole() {
        const role = sessionStorage.getItem('userRole');
        document.getElementById('login-btn').classList.toggle('hidden', !!role);
        document.getElementById('logout-btn').classList.toggle('hidden', !role);
        document.getElementById('admin-menu').classList.toggle('hidden', role !== 'admin');
        document.getElementById('student-menu').classList.toggle('hidden', role !== 'student');
        document.getElementById('pdf-upload-container').classList.toggle('hidden', role !== 'admin');
        
        renderAllCalendars();
        renderPdfList();
        if (role === 'student') renderStudentTaskRegistry();
        if (role === 'admin') renderAdminCharts();
    }
    
    function showSection(targetId) {
        document.querySelectorAll('.content-section').forEach(section => {
            section.classList.remove('active');
            section.classList.add('hidden');
        });
        
        const targetSection = document.getElementById(targetId);
        if (targetSection) {
            targetSection.classList.add('active');
            targetSection.classList.remove('hidden');
        }

        if (targetId.startsWith('curso-')) {
            const courseSection = document.getElementById(targetId);
            if(courseSection) courseSection.classList.remove('hidden');
        }

        if (targetId === 'graficos' && sessionStorage.getItem('userRole') === 'admin') {
            renderAdminCharts();
        }
    }

    // --- LÓGICA DE AUTENTICACIÓN ---
    function handleLogin(e) {
        e.preventDefault();
        const role = document.getElementById('role').value;
        const pass = document.getElementById('password').value;
        if (pass === PASSWORDS[role]) {
            sessionStorage.setItem('userRole', role);
            loginModal.classList.add('hidden');
            document.getElementById('login-form').reset();
            showSection('inicio');
            updateUIForUserRole();
        } else {
            alert('Contraseña incorrecta.');
        }
    }

    function handleLogout() {
        sessionStorage.removeItem('userRole');
        showSection('inicio');
        updateUIForUserRole();
    }

    // --- LÓGICA DEL CALENDARIO ---
    function createCalendars() {
        const coursesContainer = document.getElementById('cursos-container');
        coursesContainer.innerHTML = '';
        courses.forEach(course => {
            const courseId = `curso-${course.replace(/\s+/g, '-')}`;
            const section = document.createElement('section');
            section.id = courseId;
            section.className = 'content-section hidden';
            section.innerHTML = `<h2>Calendario de ${course} de Secundaria</h2>`;
            const calContainer = document.createElement('div');
            calContainer.id = `calendar-${course.replace(/\s+/g, '-')}-container`;
            calContainer.className = 'calendar-container';
            section.appendChild(calContainer);
            coursesContainer.appendChild(section);
        });
    }

    function renderAllCalendars() {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        renderCalendar('actividades', year, month);
        courses.forEach(course => renderCalendar(course.replace(/\s+/g, '-'), year, month));
    }
    
    function renderCalendar(id, year, month) {
        const container = document.getElementById(`calendar-${id}-container`);
        if (!container) return;
        
        container.innerHTML = '';
        const header = document.createElement('div');
        header.className = 'calendar-header';
        header.innerHTML = `<button>‹</button><h3></h3><button>›</button>`;
        container.appendChild(header);
        
        const grid = document.createElement('div');
        grid.className = 'calendar-grid';
        container.appendChild(grid);

        header.querySelector('h3').textContent = new Date(year, month).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
        header.querySelector('button:first-child').onclick = () => changeMonth(-1);
        header.querySelector('button:last-child').onclick = () => changeMonth(1);

        const firstDayOfMonth = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        
        ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].forEach(day => {
            grid.innerHTML += `<div class="calendar-day-name">${day}</div>`;
        });

        for (let i = 0; i < firstDayOfMonth; i++) grid.appendChild(document.createElement('div'));

        for (let day = 1; day <= daysInMonth; day++) {
            const dayCell = document.createElement('div');
            dayCell.className = 'calendar-day';
            const dayKey = `${id}-${year}-${month}-${day}`;
            const role = sessionStorage.getItem('userRole');
            const canEdit = (role === 'teacher' || (role === 'admin' && id !== 'actividades')) || (role === 'admin' && id === 'actividades');
            
            dayCell.innerHTML = `<span class="day-number">${day}</span><div class="day-events"></div>`;
            if (canEdit) {
                dayCell.classList.add('can-edit');
                const addTaskBtn = document.createElement('button');
                addTaskBtn.className = 'add-task-btn';
                addTaskBtn.innerHTML = '+';
                addTaskBtn.onclick = (e) => {
                    e.stopPropagation();
                    openEventModal(dayKey);
                };
                dayCell.appendChild(addTaskBtn);
            }

            const eventsContainer = dayCell.querySelector('.day-events');
            const dayEvents = events[dayKey] || [];
            
            const validEvents = dayEvents.filter(eventData => !((new Date() - new Date(eventData.timestamp)) / (1000 * 3600 * 24) > EXPIRATION_DAYS));
            if (validEvents.length < dayEvents.length) {
                events[dayKey] = validEvents;
                localStorage.setItem('cwiCalendarEvents', JSON.stringify(events));
            }
            
            validEvents.forEach(eventData => {
                const eventDiv = createEventDiv(eventData, dayKey, canEdit);
                eventsContainer.appendChild(eventDiv);
            });
            
            grid.appendChild(dayCell);
        }
    }
    
    function changeMonth(delta) {
        currentDate.setMonth(currentDate.getMonth() + delta);
        renderAllCalendars();
    }
    
    function openEventModal(dayKey, taskId = null) {
        currentDayKey = dayKey;
        currentTaskId = taskId;
        const form = document.getElementById('event-form');
        form.reset();
        
        const isActivityCalendar = dayKey.startsWith('actividades');
        document.getElementById('subject-field-wrapper').style.display = isActivityCalendar ? 'none' : 'block';
        document.getElementById('event-subject').required = !isActivityCalendar;
        document.getElementById('event-modal-title').textContent = taskId ? 'Editar Tarea/Actividad' : 'Añadir Tarea/Actividad';

        if (taskId) {
            const eventData = (events[dayKey] || []).find(e => e.id === taskId);
            if (eventData) {
                if (eventData.subject) document.getElementById('event-subject').value = eventData.subject;
                document.getElementById('event-task').value = eventData.task;
                document.getElementById('delete-event-btn').classList.remove('hidden');
            }
        } else {
            document.getElementById('delete-event-btn').classList.add('hidden');
        }
        eventModal.classList.remove('hidden');
    }
    
    function handleEventFormSubmit(e) {
        e.preventDefault();
        const task = document.getElementById('event-task').value;
        const isActivityCalendar = currentDayKey.startsWith('actividades');
        
        if (!events[currentDayKey]) {
            events[currentDayKey] = [];
        }

        if (currentTaskId) {
            const eventIndex = events[currentDayKey].findIndex(e => e.id === currentTaskId);
            if (eventIndex > -1) {
                events[currentDayKey][eventIndex].task = task;
                if (!isActivityCalendar) events[currentDayKey][eventIndex].subject = document.getElementById('event-subject').value;
            }
        } else {
            if (events[currentDayKey].length >= MAX_TASKS_PER_DAY) {
                alert(`No se pueden agregar más de ${MAX_TASKS_PER_DAY} tareas por día.`);
                return;
            }
            const newEvent = { id: Date.now(), task, timestamp: new Date().getTime() };
            if (!isActivityCalendar) newEvent.subject = document.getElementById('event-subject').value;
            events[currentDayKey].push(newEvent);
        }
        
        localStorage.setItem('cwiCalendarEvents', JSON.stringify(events));
        eventModal.classList.add('hidden');
        renderAllCalendars();
        if(sessionStorage.getItem('userRole') === 'student') renderStudentTaskRegistry();
    }
    
    function handleDeleteEvent() {
        if (currentDayKey && currentTaskId) {
            const eventIndex = (events[currentDayKey] || []).findIndex(e => e.id === currentTaskId);
            if (eventIndex > -1) {
                events[currentDayKey].splice(eventIndex, 1);
                if (events[currentDayKey].length === 0) delete events[currentDayKey];
                localStorage.setItem('cwiCalendarEvents', JSON.stringify(events));
                eventModal.classList.add('hidden');
                renderAllCalendars();
                if (sessionStorage.getItem('userRole') === 'student') renderStudentTaskRegistry();
            }
        }
    }
    
    // --- FUNCIÓN DE COLOR ACTUALIZADA ---
    function getSubjectColorClass(subject) {
        if (!subject) return 'default';
        // Normaliza el texto: minúsculas y sin acentos
        const s = subject.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        
        if (s.includes('sociales')) return 'sociales';
        if (s.includes('lenguaje')) return 'lenguaje';
        if (s.includes('biologia')) return 'biologia';
        if (s.includes('matematica')) return 'matematica';
        if (s.includes('musica')) return 'musica';
        if (s.includes('ingles')) return 'ingles';
        if (s.includes('fisica')) return 'fisica';
        if (s.includes('filosofia')) return 'filosofia';
        if (s.includes('educacion fisica') || s.includes('ed. fisica') || s.includes('ed fisica')) return 'ed-fisica';
        if (s.includes('religion')) return 'religion';
        if (s.includes('artes plasticas') || s.includes('artes')) return 'artes';
        if (s.includes('quimica')) return 'quimica';
        
        return 'default'; // Color por defecto si no coincide
    }

    function createEventDiv(eventData, dayKey, canEdit) {
        const eventDiv = document.createElement('div');
        const colorClass = getSubjectColorClass(eventData.subject);
        eventDiv.className = `event event-${colorClass}`;
        
        if (canEdit) {
            eventDiv.classList.add('can-edit');
            eventDiv.onclick = (e) => {
                e.stopPropagation();
                openEventModal(dayKey, eventData.id);
            };
        }
        
        eventDiv.innerHTML = eventData.subject ? `<strong>${eventData.subject}</strong>${eventData.task}` : eventData.task;
        return eventDiv;
    }

    function getCourseIdFromKey(dayKey) {
        const parts = dayKey.split('-');
        const yearIndex = parts.findIndex(p => p.length === 4 && !isNaN(p));
        if (yearIndex > 0) {
            return parts.slice(0, yearIndex).join('-');
        }
        return null;
    }

    function renderStudentTaskRegistry() {
        const incompleteList = document.getElementById('incomplete-tasks');
        const completeList = document.getElementById('complete-tasks');
        incompleteList.innerHTML = '';
        completeList.innerHTML = '';

        Object.keys(events).forEach(dayKey => {
            const courseId = getCourseIdFromKey(dayKey);
            if (!courseId) return; 
            
            events[dayKey].forEach(event => {
                const listItem = document.createElement('li');
                const colorClass = getSubjectColorClass(event.subject);
                listItem.className = `task-item task-item-${colorClass}`;
                
                const isCompleted = !!completedTasks[event.id];
                listItem.classList.toggle('completed', isCompleted);
                const courseName = courseId.replace(/-/g, ' ');

                listItem.innerHTML = `
                    <input type="checkbox" id="task-${event.id}" ${isCompleted ? 'checked' : ''}>
                    <label for="task-${event.id}">
                        <strong>${event.subject}</strong> (${courseName})<br>
                        ${event.task}
                    </label>
                `;
                
                listItem.querySelector('input').onchange = () => toggleTaskCompletion(event.id);

                if(isCompleted) completeList.appendChild(listItem);
                else incompleteList.appendChild(listItem);
            });
        });
    }
    
    function toggleTaskCompletion(taskId) {
        if(completedTasks[taskId]) delete completedTasks[taskId];
        else completedTasks[taskId] = true;
        localStorage.setItem('cwiCompletedTasks', JSON.stringify(completedTasks));
        renderStudentTaskRegistry();
    }
    
    function renderAdminCharts() {
        renderTeacherTaskStats();
        renderStudentCompletionStatsByCourse();
    }

    function renderTeacherTaskStats() {
        const chartContainer = document.getElementById('teacher-stats-chart');
        chartContainer.innerHTML = '';
        const taskCounts = {};
        const courseIds = courses.map(c => c.replace(/\s+/g, '-'));
        courseIds.forEach(c => taskCounts[c] = 0);

        for (const dayKey in events) {
            const courseId = getCourseIdFromKey(dayKey);
            if (courseId && taskCounts.hasOwnProperty(courseId)) {
                taskCounts[courseId] += events[dayKey].length;
            }
        }

        const maxTasks = Math.max(...Object.values(taskCounts), 1);

        for (const courseId in taskCounts) {
            const count = taskCounts[courseId];
            const barHeight = (count / maxTasks) * 100;
            const bar = document.createElement('div');
            bar.className = 'bar';
            bar.style.height = `${barHeight}%`;
            const courseName = courseId.replace(/-/g, ' ');
            bar.innerHTML = `<span class="bar-value">${count}</span><span class="bar-label">${courseName}</span>`;
            chartContainer.appendChild(bar);
        }
    }

    function renderStudentCompletionStatsByCourse() {
        const container = document.getElementById('student-course-stats-chart');
        container.innerHTML = '';
        const stats = {};
        courses.forEach(c => stats[c.replace(/\s+/g, '-')] = { total: 0, completed: 0 });

        for(const dayKey in events) {
            const courseId = getCourseIdFromKey(dayKey);
            if (courseId && stats[courseId]) {
                events[dayKey].forEach(task => {
                    stats[courseId].total++;
                    if(completedTasks[task.id]) {
                        stats[courseId].completed++;
                    }
                });
            }
        }

        let hasData = false;
        for (const courseId in stats) {
            const courseStats = stats[courseId];
            if (courseStats.total === 0) continue;
            hasData = true;
            
            const percent = ((courseStats.completed / courseStats.total) * 100).toFixed(1);
            const courseName = courseId.replace(/-/g, ' ');
            
            const item = document.createElement('div');
            item.className = 'course-stat-item';
            item.innerHTML = `
                <p class="progress-label">${courseName}</p>
                <div class="progress-bar-container">
                    <div class="progress-bar progress-bar-complete" style="width: ${percent}%">${percent}%</div>
                </div>
                <p class="stat-details">${courseStats.completed} de ${courseStats.total} tareas completadas.</p>
            `;
            container.appendChild(item);
        }
        if(!hasData) container.innerHTML = '<p>No hay datos de tareas de estudiantes para mostrar.</p>';
    }

    function handlePdfUpload(e) {
        const file = e.target.files[0];
        if (!file || file.type !== 'application/pdf') {
            alert('Por favor, selecciona un archivo PDF.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            pdfFiles.push({ name: file.name, data: event.target.result });
            localStorage.setItem('cwiPdfFiles', JSON.stringify(pdfFiles));
            renderPdfList();
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    }
    
    function renderPdfList() {
        const list = document.getElementById('pdf-list');
        list.innerHTML = '';
        if (pdfFiles.length === 0) {
            list.innerHTML = '<li>No hay archivos disponibles.</li>';
            return;
        }
        pdfFiles.forEach(file => {
            const listItem = document.createElement('li');
            listItem.innerHTML = `<a href="${file.data}" target="_blank" rel="noopener noreferrer">${file.name}</a>`;
            list.appendChild(listItem);
        });
    }

    function addEventListeners() {
        document.getElementById('toggle-sidebar').addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            content.classList.toggle('expanded');
        });
        document.getElementById('login-btn').addEventListener('click', () => loginModal.classList.remove('hidden'));
        document.getElementById('logout-btn').addEventListener('click', handleLogout);
        document.querySelectorAll('.close-button').forEach(btn => btn.onclick = () => {
            loginModal.classList.add('hidden');
            eventModal.classList.add('hidden');
        });
        document.getElementById('login-form').addEventListener('submit', handleLogin);
        document.getElementById('event-form').addEventListener('submit', handleEventFormSubmit);
        document.getElementById('delete-event-btn').addEventListener('click', handleDeleteEvent);
        pdfUploadInput.addEventListener('change', handlePdfUpload);

        sidebar.addEventListener('click', (e) => {
            const navLink = e.target.closest('.nav-link');
            const dropdownToggle = e.target.closest('.dropdown-toggle');

            if (navLink) {
                e.preventDefault();
                if (navLink.dataset.target) {
                    showSection(navLink.dataset.target);
                }
            }

            if (dropdownToggle) {
                e.preventDefault();
                const targetId = dropdownToggle.getAttribute('href').substring(1);
                const targetUl = document.getElementById(targetId);
                if (targetUl) {
                    const isExpanded = targetUl.classList.contains('show');
                    targetUl.classList.toggle('show');
                    dropdownToggle.setAttribute('aria-expanded', String(!isExpanded));
                }
            }
        });
    }

    initializeApp();
});