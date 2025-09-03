        // SQL.js Database Implementation
        class PlantDatabase {
            constructor() {
                this.db = null;
                this.currentDate = new Date();
                this.calendarDate = new Date();
                this.initConfig = {
                    locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`
                };
            }

            async initDatabase() {
                try {
                    // Initialize SQL.js
                    const SQL = await initSqlJs(this.initConfig);
                    
                    // Try to load existing database from IndexedDB
                    const savedDb = await this.loadDatabaseFromStorage();
                    
                    if (savedDb) {
                        this.db = new SQL.Database(savedDb);
                    } else {
                        this.db = new SQL.Database();
                        this.createTables();
                        this.insertSampleData();
                    }
                    
                    this.renderAll();
                    this.hideLoading();
                } catch (error) {
                    console.error('Failed to initialize database:', error);
                    this.hideLoading();
                    this.showNotification('Database initialization failed');
                }
            }

            async loadDatabaseFromStorage() {
                return new Promise((resolve) => {
                    const request = indexedDB.open('PlantCareDB', 1);
                    
                    request.onerror = () => resolve(null);
                    
                    request.onsuccess = (event) => {
                        const db = event.target.result;
                        const transaction = db.transaction(['database'], 'readonly');
                        const objectStore = transaction.objectStore('database');
                        const getRequest = objectStore.get('plantcare');
                        
                        getRequest.onsuccess = () => {
                            resolve(getRequest.result ? getRequest.result.data : null);
                        };
                        
                        getRequest.onerror = () => resolve(null);
                    };
                    
                    request.onupgradeneeded = (event) => {
                        const db = event.target.result;
                        if (!db.objectStoreNames.contains('database')) {
                            db.createObjectStore('database');
                        }
                    };
                });
            }

            async saveDatabaseToStorage() {
                try {
                    const data = this.db.export();
                    
                    return new Promise((resolve, reject) => {
                        const request = indexedDB.open('PlantCareDB', 1);
                        
                        request.onerror = () => reject(request.error);
                        
                        request.onsuccess = (event) => {
                            const db = event.target.result;
                            const transaction = db.transaction(['database'], 'readwrite');
                            const objectStore = transaction.objectStore('database');
                            const putRequest = objectStore.put({ data: data }, 'plantcare');
                            
                            putRequest.onsuccess = () => resolve();
                            putRequest.onerror = () => reject(putRequest.error);
                        };
                        
                        request.onupgradeneeded = (event) => {
                            const db = event.target.result;
                            if (!db.objectStoreNames.contains('database')) {
                                db.createObjectStore('database');
                            }
                        };
                    });
                } catch (error) {
                    console.error('Failed to save database:', error);
                }
            }

            createTables() {
                // Create plants table
                this.db.run(`
                    CREATE TABLE IF NOT EXISTS plants (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        name TEXT NOT NULL,
                        type TEXT NOT NULL,
                        location TEXT NOT NULL,
                        watering_frequency INTEGER NOT NULL,
                        fertilizing_frequency INTEGER NOT NULL,
                        last_watered DATE NOT NULL,
                        last_fertilized DATE NOT NULL,
                        image TEXT,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                `);

                // Create custom_reminders table
                this.db.run(`
                    CREATE TABLE IF NOT EXISTS custom_reminders (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        plant_id INTEGER NOT NULL,
                        reminder_type TEXT NOT NULL,
                        due_date DATE NOT NULL,
                        notes TEXT,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
                    )
                `);
            }

            hideLoading() {
                document.getElementById('loading').classList.add('hidden');
            }

            formatDate(date) {
                return date.toISOString().split('T')[0];
            }

            insertSampleData() {
                const samplePlants = [
                    {
                        name: 'Aloe Vera',
                        type: 'succulent',
                        location: 'indoor',
                        watering_frequency: 14,
                        fertilizing_frequency: 60,
                        last_watered: this.formatDate(new Date(Date.now() - 12 * 24 * 60 * 60 * 1000)),
                        last_fertilized: this.formatDate(new Date(Date.now() - 45 * 24 * 60 * 60 * 1000))
                    },
                    {
                        name: 'Monstera Deliciosa',
                        type: 'foliage',
                        location: 'indoor',
                        watering_frequency: 7,
                        fertilizing_frequency: 30,
                        last_watered: this.formatDate(new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)),
                        last_fertilized: this.formatDate(new Date(Date.now() - 28 * 24 * 60 * 60 * 1000))
                    },
                    {
                        name: 'Peace Lily',
                        type: 'flowering',
                        location: 'indoor',
                        watering_frequency: 5,
                        fertilizing_frequency: 21,
                        last_watered: this.formatDate(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000)),
                        last_fertilized: this.formatDate(new Date(Date.now() - 15 * 24 * 60 * 60 * 1000))
                    }
                ];

                samplePlants.forEach(plant => {
                    this.db.run(`
                        INSERT INTO plants (name, type, location, watering_frequency, fertilizing_frequency, last_watered, last_fertilized)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                    `, [plant.name, plant.type, plant.location, plant.watering_frequency, plant.fertilizing_frequency, plant.last_watered, plant.last_fertilized]);
                });

                this.saveDatabaseToStorage();
            }

            addPlant(plantData) {
                const stmt = this.db.prepare(`
                    INSERT INTO plants (name, type, location, watering_frequency, fertilizing_frequency, last_watered, last_fertilized, image)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `);
                
                const today = this.formatDate(new Date());
                stmt.run([
                    plantData.name,
                    plantData.type,
                    plantData.location,
                    plantData.watering_frequency,
                    plantData.fertilizing_frequency,
                    today,
                    today,
                    plantData.image
                ]);
                stmt.free();
                
                this.saveDatabaseToStorage();
                return { ...plantData, id: this.db.exec("SELECT last_insert_rowid()")[0].values[0][0] };
            }

            updatePlant(plantId, plantData) {
                const updates = [];
                const values = [];
                
                Object.keys(plantData).forEach(key => {
                    if (plantData[key] !== undefined) {
                        updates.push(`${key} = ?`);
                        values.push(plantData[key]);
                    }
                });
                
                if (updates.length > 0) {
                    values.push(plantId);
                    this.db.run(`UPDATE plants SET ${updates.join(', ')} WHERE id = ?`, values);
                    this.saveDatabaseToStorage();
                }
            }

            deletePlant(plantId) {
                this.db.run('DELETE FROM plants WHERE id = ?', [plantId]);
                this.db.run('DELETE FROM custom_reminders WHERE plant_id = ?', [plantId]);
                this.saveDatabaseToStorage();
            }

            getAllPlants() {
                const result = this.db.exec('SELECT * FROM plants ORDER BY name');
                if (result.length === 0) return [];
                
                const columns = result[0].columns;
                const values = result[0].values;
                
                return values.map(row => {
                    const plant = {};
                    columns.forEach((col, index) => {
                        plant[col] = row[index];
                    });
                    return plant;
                });
            }

            addCustomReminder(reminder) {
                const stmt = this.db.prepare(`
                    INSERT INTO custom_reminders (plant_id, reminder_type, due_date, notes)
                    VALUES (?, ?, ?, ?)
                `);
                
                stmt.run([
                    reminder.plant_id,
                    reminder.reminder_type,
                    reminder.due_date,
                    reminder.notes || null
                ]);
                stmt.free();
                
                this.saveDatabaseToStorage();
                return { ...reminder, id: this.db.exec("SELECT last_insert_rowid()")[0].values[0][0] };
            }

            deleteCustomReminder(reminderId) {
                this.db.run('DELETE FROM custom_reminders WHERE id = ?', [reminderId]);
                this.saveDatabaseToStorage();
            }

            getTodaysReminders() {
                const reminders = [];
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const plants = this.getAllPlants();

                // Auto-generated reminders from plant care schedules
                plants.forEach(plant => {
                    const lastWatered = new Date(plant.last_watered);
                    const nextWaterDate = new Date(lastWatered);
                    nextWaterDate.setDate(lastWatered.getDate() + plant.watering_frequency);
                    nextWaterDate.setHours(0, 0, 0, 0);

                    if (nextWaterDate <= today) {
                        reminders.push({
                            id: `auto-water-${plant.id}`,
                            plant_id: plant.id,
                            plant_name: plant.name,
                            reminder_type: 'water',
                            due_date: this.formatDate(nextWaterDate),
                            status: nextWaterDate < today ? 'overdue' : 'due',
                            auto: true
                        });
                    }

                    const lastFertilized = new Date(plant.last_fertilized);
                    const nextFertilizeDate = new Date(lastFertilized);
                    nextFertilizeDate.setDate(lastFertilized.getDate() + plant.fertilizing_frequency);
                    nextFertilizeDate.setHours(0, 0, 0, 0);

                    if (nextFertilizeDate <= today) {
                        reminders.push({
                            id: `auto-fertilize-${plant.id}`,
                            plant_id: plant.id,
                            plant_name: plant.name,
                            reminder_type: 'fertilize',
                            due_date: this.formatDate(nextFertilizeDate),
                            status: nextFertilizeDate < today ? 'overdue' : 'due',
                            auto: true
                        });
                    }
                });

                // Custom reminders
                const customResult = this.db.exec(`
                    SELECT cr.*, p.name as plant_name 
                    FROM custom_reminders cr 
                    JOIN plants p ON cr.plant_id = p.id 
                    WHERE cr.due_date <= date('now')
                `);
                
                if (customResult.length > 0) {
                    const columns = customResult[0].columns;
                    const values = customResult[0].values;
                    
                    values.forEach(row => {
                        const reminder = {};
                        columns.forEach((col, index) => {
                            reminder[col] = row[index];
                        });
                        
                        const reminderDate = new Date(reminder.due_date);
                        reminderDate.setHours(0, 0, 0, 0);
                        
                        reminders.push({
                            ...reminder,
                            status: reminderDate < today ? 'overdue' : 'due',
                            auto: false
                        });
                    });
                }

                return reminders.sort((a, b) => {
                    if (a.status === 'overdue' && b.status !== 'overdue') return -1;
                    if (b.status === 'overdue' && a.status !== 'overdue') return 1;
                    return new Date(a.due_date) - new Date(b.due_date);
                });
            }

            getPlantStatus(plant) {
                const today = new Date();
                const lastWatered = new Date(plant.last_watered);
                const daysSinceWatered = Math.floor((today - lastWatered) / (1000 * 60 * 60 * 24));
                
                if (daysSinceWatered >= plant.watering_frequency + 2) return 'danger';
                if (daysSinceWatered >= plant.watering_frequency) return 'warning';
                return 'good';
            }

            getNextCareDate(plant) {
                const lastWatered = new Date(plant.last_watered);
                const nextWaterDate = new Date(lastWatered);
                nextWaterDate.setDate(lastWatered.getDate() + plant.watering_frequency);
                
                const options = { month: 'short', day: 'numeric' };
                return nextWaterDate.toLocaleDateString('en-US', options);
            }

            getStats() {
                const plants = this.getAllPlants();
                const reminders = this.getTodaysReminders();
                
                const totalPlants = plants.length;
                const dueToday = reminders.length;
                const wellWatered = plants.filter(p => this.getPlantStatus(p) === 'good').length;
                const healthScore = totalPlants > 0 ? Math.round((wellWatered / totalPlants) * 100) : 100;

                return { totalPlants, dueToday, wellWatered, healthScore };
            }

            getCalendarTasks(year, month) {
                const plants = this.getAllPlants();
                const tasks = {};
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                plants.forEach(plant => {
                    // Calculate watering dates for the month
                    let currentDate = new Date(plant.last_watered);
                    currentDate.setDate(currentDate.getDate() + plant.watering_frequency);
                    
                    while (currentDate.getFullYear() === year && currentDate.getMonth() === month) {
                        const dateStr = this.formatDate(currentDate);
                        if (!tasks[dateStr]) tasks[dateStr] = [];
                        
                        const isOverdue = currentDate < today;
                        tasks[dateStr].push({
                            plant: plant.name,
                            type: 'water',
                            overdue: isOverdue
                        });
                        
                        currentDate.setDate(currentDate.getDate() + plant.watering_frequency);
                    }

                    // Calculate fertilizing dates
                    let fertilizeDate = new Date(plant.last_fertilized);
                    fertilizeDate.setDate(fertilizeDate.getDate() + plant.fertilizing_frequency);
                    
                    while (fertilizeDate.getFullYear() === year && fertilizeDate.getMonth() === month) {
                        const dateStr = this.formatDate(fertilizeDate);
                        if (!tasks[dateStr]) tasks[dateStr] = [];
                        
                        const isOverdue = fertilizeDate < today;
                        tasks[dateStr].push({
                            plant: plant.name,
                            type: 'fertilize',
                            overdue: isOverdue
                        });
                        
                        fertilizeDate.setDate(fertilizeDate.getDate() + plant.fertilizing_frequency);
                    }
                });

                // Add custom reminders
                const customResult = this.db.exec(`
                    SELECT cr.*, p.name as plant_name 
                    FROM custom_reminders cr 
                    JOIN plants p ON cr.plant_id = p.id
                `);
                
                if (customResult.length > 0) {
                    const columns = customResult[0].columns;
                    const values = customResult[0].values;
                    
                    values.forEach(row => {
                        const reminder = {};
                        columns.forEach((col, index) => {
                            reminder[col] = row[index];
                        });
                        
                        const reminderDate = new Date(reminder.due_date);
                        if (reminderDate.getFullYear() === year && reminderDate.getMonth() === month) {
                            const dateStr = this.formatDate(reminderDate);
                            if (!tasks[dateStr]) tasks[dateStr] = [];
                            
                            const isOverdue = reminderDate < today;
                            tasks[dateStr].push({
                                plant: reminder.plant_name,
                                type: reminder.reminder_type,
                                overdue: isOverdue
                            });
                        }
                    });
                }

                return tasks;
            }

            markTaskComplete(plantId, taskType) {
                const today = this.formatDate(new Date());
                
                if (taskType === 'water') {
                    this.db.run('UPDATE plants SET last_watered = ? WHERE id = ?', [today, plantId]);
                } else if (taskType === 'fertilize') {
                    this.db.run('UPDATE plants SET last_fertilized = ? WHERE id = ?', [today, plantId]);
                }
                
                this.saveDatabaseToStorage();
            }

            renderAll() {
                this.renderStats();
                this.renderPlants();
                this.renderReminders();
                this.renderCalendar();
                this.updateReminderPlantOptions();
            }

            renderStats() {
                const stats = this.getStats();
                document.getElementById('totalPlants').textContent = stats.totalPlants;
                document.getElementById('dueToday').textContent = stats.dueToday;
                document.getElementById('wellWatered').textContent = stats.wellWatered;
                document.getElementById('healthScore').textContent = stats.healthScore + '%';
            }

            renderPlants() {
                const grid = document.getElementById('plantsGrid');
                const plants = this.getAllPlants();
                grid.innerHTML = '';

                if (plants.length === 0) {
                    grid.innerHTML = `
                        <div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #999;">
                            <div style="font-size: 48px; margin-bottom: 20px;">🌱</div>
                            <h3>No plants yet!</h3>
                            <p>Add your first plant to get started.</p>
                        </div>
                    `;
                    return;
                }

                plants.forEach(plant => {
                    const status = this.getPlantStatus(plant);
                    const nextCare = this.getNextCareDate(plant);
                    
                    const card = document.createElement('div');
                    card.className = 'plant-card';
                    
                    let imageHTML = '';
                    if (plant.image) {
                        imageHTML = `<div class="plant-image has-image" style="background-image: url(${plant.image})"></div>`;
                    } else {
                        imageHTML = `<div class="plant-image">🌿</div>`;
                    }
                    
                    card.innerHTML = `
                        <div class="plant-actions">
                            <button class="action-btn water-btn" onclick="waterPlant(${plant.id})" title="Water now">💧</button>
                            <button class="action-btn" onclick="editPlant(${plant.id})" title="Edit plant" style="color: var(--primary-medium);">✏️</button>
                            <button class="action-btn delete-btn" onclick="confirmDelete(${plant.id})" title="Delete plant">🗑️</button>
                        </div>
                        ${imageHTML}
                        <div class="plant-name">${plant.name}</div>
                        <div class="plant-type">${plant.type.charAt(0).toUpperCase() + plant.type.slice(1)} • ${plant.location}</div>
                        <div class="care-status">
                            <div class="status-dot ${status}"></div>
                            <span style="font-size: 12px; color: var(--primary-medium);">
                                ${status === 'good' ? 'Healthy' : status === 'warning' ? 'Needs attention' : 'Urgent care needed'}
                            </span>
                        </div>
                        <div class="next-care">Next watering: ${nextCare}</div>
                    `;
                    
                    card.addEventListener('click', (e) => {
                        if (!e.target.closest('.plant-actions')) {
                            showPlantDetails(plant);
                        }
                    });
                    grid.appendChild(card);
                });
            }

            renderReminders() {
                const list = document.getElementById('remindersList');
                const reminders = this.getTodaysReminders();
                list.innerHTML = '';

                if (reminders.length === 0) {
                    list.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">No reminders today! 🎉</div>';
                    return;
                }

                reminders.slice(0, 10).forEach(reminder => {
                    const item = document.createElement('div');
                    item.className = 'reminder-item';
                    
                    const iconColor = this.getReminderIconColor(reminder.reminder_type);
                    const icon = this.getReminderIcon(reminder.reminder_type);
                    const task = this.getReminderTaskName(reminder.reminder_type);
                    
                    item.innerHTML = `
                        <div class="reminder-icon" style="background: ${iconColor};">${icon}</div>
                        <div class="reminder-content">
                            <div class="reminder-plant">${reminder.plant_name}</div>
                            <div class="reminder-task">${task} needed</div>
                            <div class="reminder-time">${reminder.status === 'overdue' ? 'Overdue' : 'Due today'}</div>
                            ${reminder.notes ? `<div class="reminder-time">${reminder.notes}</div>` : ''}
                        </div>
                        <div class="reminder-actions">
                            ${reminder.auto ? 
                                `<button class="btn btn-primary btn-small" onclick="completeReminder('${reminder.id}')">Done</button>` :
                                `<button class="btn btn-primary btn-small" onclick="completeReminder('${reminder.id}')">Done</button>
                                 <button class="btn btn-danger btn-small" onclick="deleteReminder('${reminder.id}')">×</button>`
                            }
                        </div>
                    `;
                    
                    list.appendChild(item);
                });
            }

            getReminderIcon(type) {
                const icons = {
                    water: '💧',
                    fertilize: '🌱',
                    pruning: '✂️',
                    repotting: '🪴',
                    inspection: '🔍'
                };
                return icons[type] || '📝';
            }

            getReminderIconColor(type) {
                const colors = {
                    water: 'var(--primary-medium)',
                    fertilize: 'var(--warning)',
                    pruning: '#8e44ad',
                    repotting: '#e67e22',
                    inspection: '#3498db'
                };
                return colors[type] || 'var(--primary-medium)';
            }

            getReminderTaskName(type) {
                const names = {
                    water: 'Water',
                    fertilize: 'Fertilize',
                    pruning: 'Prune',
                    repotting: 'Repot',
                    inspection: 'Check health'
                };
                return names[type] || 'Care';
            }

            renderCalendar() {
                const year = this.calendarDate.getFullYear();
                const month = this.calendarDate.getMonth();
                const today = new Date();
                
                // Update month display
                const monthNames = ["January", "February", "March", "April", "May", "June",
                    "July", "August", "September", "October", "November", "December"
                ];
                document.getElementById('currentMonth').textContent = `${monthNames[month]} ${year}`;
                
                // Get calendar tasks
                const tasks = this.getCalendarTasks(year, month);
                
                // Create calendar grid
                const grid = document.getElementById('calendarGrid');
                grid.innerHTML = '';
                
                // Add day headers
                const dayHeaders = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
                dayHeaders.forEach(day => {
                    const header = document.createElement('div');
                    header.className = 'calendar-header';
                    header.textContent = day;
                    grid.appendChild(header);
                });
                
                // Get first day of month and number of days
                const firstDay = new Date(year, month, 1).getDay();
                const daysInMonth = new Date(year, month + 1, 0).getDate();
                
                // Add empty cells for days before the first day
                for (let i = 0; i < firstDay; i++) {
                    const emptyDay = document.createElement('div');
                    emptyDay.className = 'calendar-day';
                    grid.appendChild(emptyDay);
                }
                
                // Add days of the month
                for (let day = 1; day <= daysInMonth; day++) {
                    const dayElement = document.createElement('div');
                    dayElement.className = 'calendar-day';
                    dayElement.textContent = day;
                    
                    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const dayTasks = tasks[dateStr] || [];
                    
                    // Check if it's today
                    if (today.getDate() === day && today.getMonth() === month && today.getFullYear() === year) {
                        dayElement.classList.add('today');
                    }
                    
                    // Check for tasks
                    if (dayTasks.length > 0) {
                        const hasOverdue = dayTasks.some(task => task.overdue);
                        if (hasOverdue) {
                            dayElement.classList.add('overdue');
                        } else {
                            dayElement.classList.add('has-task');
                        }
                        
                        // Add tooltip on hover
                        dayElement.title = dayTasks.map(task => 
                            `${task.plant}: ${this.getReminderTaskName(task.type)}`
                        ).join('\n');
                    }
                    
                    grid.appendChild(dayElement);
                }
            }

            updateReminderPlantOptions() {
                const select = document.getElementById('reminderPlant');
                const plants = this.getAllPlants();
                select.innerHTML = '<option value="">Select plant...</option>';
                
                plants.forEach(plant => {
                    const option = document.createElement('option');
                    option.value = plant.id;
                    option.textContent = plant.name;
                    select.appendChild(option);
                });
            }
        }

        // Initialize database
        let db;

        // UI Functions
        function changeMonth(direction) {
            db.calendarDate.setMonth(db.calendarDate.getMonth() + direction);
            db.renderCalendar();
        }

        function waterPlant(plantId) {
            db.markTaskComplete(plantId, 'water');
            db.renderAll();
            
            const plants = db.getAllPlants();
            const plant = plants.find(p => p.id === plantId);
            if (plant) {
                showNotification(`${plant.name} has been watered!`);
            }
        }

        function editPlant(plantId) {
            const plants = db.getAllPlants();
            const plant = plants.find(p => p.id === plantId);
            if (!plant) return;
            
            // Populate edit form
            document.getElementById('editPlantId').value = plant.id;
            document.getElementById('editPlantName').value = plant.name;
            document.getElementById('editPlantType').value = plant.type;
            document.getElementById('editWateringFreq').value = plant.watering_frequency;
            document.getElementById('editFertilizingFreq').value = plant.fertilizing_frequency;
            document.getElementById('editLocation').value = plant.location;
            
            const preview = document.getElementById('editImagePreview');
            if (plant.image) {
                preview.style.backgroundImage = `url(${plant.image})`;
                preview.textContent = '';
            } else {
                preview.style.backgroundImage = 'none';
                preview.textContent = 'Current image';
            }
            
            document.getElementById('editPlantModal').style.display = 'block';
        }

        function closeEditPlantModal() {
            document.getElementById('editPlantModal').style.display = 'none';
            document.getElementById('editPlantForm').reset();
            document.getElementById('editImagePreview').style.backgroundImage = 'none';
            document.getElementById('editImagePreview').textContent = 'Current image';
        }

        function confirmDelete(plantId) {
            const plants = db.getAllPlants();
            const plant = plants.find(p => p.id === plantId);
            if (plant) {
                const modal = document.createElement('div');
                modal.className = 'confirmation-modal';
                modal.innerHTML = `
                    <div class="confirmation-content">
                        <h3>Delete ${plant.name}?</h3>
                        <p>This action cannot be undone.</p>
                        <div style="margin-top: 20px;">
                            <button class="btn btn-danger" onclick="deletePlant(${plantId})">Delete</button>
                            <button class="btn btn-secondary" onclick="this.closest('.confirmation-modal').remove()">Cancel</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(modal);
            }
        }

        function deletePlant(plantId) {
            db.deletePlant(plantId);
            db.renderAll();
            document.querySelector('.confirmation-modal').remove();
            showNotification('Plant deleted successfully');
        }

        function completeReminder(reminderId) {
            if (reminderId.startsWith('auto-')) {
                const [, type, plantId] = reminderId.split('-');
                db.markTaskComplete(parseInt(plantId), type);
                showNotification(`Task completed!`);
            } else {
                db.deleteCustomReminder(parseInt(reminderId));
                showNotification('Reminder completed!');
            }
            db.renderAll();
        }

        function deleteReminder(reminderId) {
            if (!reminderId.startsWith('auto-')) {
                db.deleteCustomReminder(parseInt(reminderId));
                db.renderAll();
                showNotification('Reminder deleted');
            }
        }

        function showPlantDetails(plant) {
            const lastWatered = new Date(plant.last_watered).toLocaleDateString();
            const lastFertilized = new Date(plant.last_fertilized).toLocaleDateString();
            const daysSinceWatered = Math.floor((new Date() - new Date(plant.last_watered)) / (1000 * 60 * 60 * 24));
            
            alert(`${plant.name}
            
Type: ${plant.type}
Location: ${plant.location}
Last watered: ${lastWatered} (${daysSinceWatered} days ago)
Last fertilized: ${lastFertilized}
Watering frequency: Every ${plant.watering_frequency} days
Fertilizing frequency: Every ${plant.fertilizing_frequency} days`);
        }

        function showNotification(message) {
            const notification = document.createElement('div');
            notification.className = 'notification';
            notification.textContent = message;
            document.body.appendChild(notification);
            
            setTimeout(() => {
                notification.remove();
            }, 3000);
        }

        function openAddPlantModal() {
            document.getElementById('addPlantModal').style.display = 'block';
        }

        function closeAddPlantModal() {
            document.getElementById('addPlantModal').style.display = 'none';
            document.getElementById('addPlantForm').reset();
            document.getElementById('imagePreview').style.backgroundImage = 'none';
            document.getElementById('imagePreview').textContent = 'No image selected';
        }

        function openAddReminderModal() {
            db.updateReminderPlantOptions();
            document.getElementById('addReminderModal').style.display = 'block';
            // Set default date to tomorrow
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            document.getElementById('reminderDate').value = tomorrow.toISOString().split('T')[0];
        }

        function closeAddReminderModal() {
            document.getElementById('addReminderModal').style.display = 'none';
            document.getElementById('addReminderForm').reset();
        }

        // Image preview functionality for both add and edit forms
        document.addEventListener('DOMContentLoaded', function() {
            document.getElementById('plantImage').addEventListener('change', function(event) {
                const file = event.target.files[0];
                const preview = document.getElementById('imagePreview');

                if (file) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        preview.style.backgroundImage = `url(${e.target.result})`;
                        preview.textContent = '';
                    }
                    reader.readAsDataURL(file);
                } else {
                    preview.style.backgroundImage = 'none';
                    preview.textContent = 'No image selected';
                }
            });

            document.getElementById('editPlantImage').addEventListener('change', function(event) {
                const file = event.target.files[0];
                const preview = document.getElementById('editImagePreview');

                if (file) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        preview.style.backgroundImage = `url(${e.target.result})`;
                        preview.textContent = '';
                    }
                    reader.readAsDataURL(file);
                } else {
                    preview.style.backgroundImage = 'none';
                    preview.textContent = 'Current image';
                }
            });

            // Form submissions
            document.getElementById('addPlantForm').addEventListener('submit', function(e) {
                e.preventDefault();
                
                const plantData = {
                    name: document.getElementById('plantName').value,
                    type: document.getElementById('plantType').value,
                    location: document.getElementById('location').value,
                    watering_frequency: parseInt(document.getElementById('wateringFreq').value),
                    fertilizing_frequency: parseInt(document.getElementById('fertilizingFreq').value),
                    image: null
                };

                // Handle image
                const fileInput = document.getElementById('plantImage');
                if (fileInput.files[0]) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        plantData.image = e.target.result;
                        db.addPlant(plantData);
                        db.renderAll();
                        closeAddPlantModal();
                        showNotification(`${plantData.name} added successfully!`);
                    };
                    reader.readAsDataURL(fileInput.files[0]);
                } else {
                    db.addPlant(plantData);
                    db.renderAll();
                    closeAddPlantModal();
                    showNotification(`${plantData.name} added successfully!`);
                }
            });

            document.getElementById('editPlantForm').addEventListener('submit', function(e) {
                e.preventDefault();
                
                const plantId = parseInt(document.getElementById('editPlantId').value);
                const plantData = {
                    name: document.getElementById('editPlantName').value,
                    type: document.getElementById('editPlantType').value,
                    location: document.getElementById('editLocation').value,
                    watering_frequency: parseInt(document.getElementById('editWateringFreq').value),
                    fertilizing_frequency: parseInt(document.getElementById('editFertilizingFreq').value)
                };

                // Handle image
                const fileInput = document.getElementById('editPlantImage');
                if (fileInput.files[0]) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        plantData.image = e.target.result;
                        db.updatePlant(plantId, plantData);
                        db.renderAll();
                        closeEditPlantModal();
                        showNotification(`${plantData.name} updated successfully!`);
                    };
                    reader.readAsDataURL(fileInput.files[0]);
                } else {
                    db.updatePlant(plantId, plantData);
                    db.renderAll();
                    closeEditPlantModal();
                    showNotification(`${plantData.name} updated successfully!`);
                }
            });

            document.getElementById('addReminderForm').addEventListener('submit', function(e) {
                e.preventDefault();
                
                const plantId = document.getElementById('reminderPlant').value;
                if (!plantId) {
                    showNotification('Please select a plant for the reminder');
                    return;
                }
                
                const reminderData = {
                    plant_id: parseInt(plantId),
                    reminder_type: document.getElementById('reminderType').value,
                    due_date: document.getElementById('reminderDate').value,
                    notes: document.getElementById('reminderNotes').value
                };
                
                db.addCustomReminder(reminderData);
                db.renderAll();
                closeAddReminderModal();
                showNotification('Reminder added successfully!');
            });

            // Close modals when clicking outside
            window.addEventListener('click', function(e) {
                const plantModal = document.getElementById('addPlantModal');
                const editModal = document.getElementById('editPlantModal');
                const reminderModal = document.getElementById('addReminderModal');
                
                if (e.target === plantModal) {
                    closeAddPlantModal();
                }
                if (e.target === editModal) {
                    closeEditPlantModal();
                }
                if (e.target === reminderModal) {
                    closeAddReminderModal();
                }
            });

            // Initialize database
            db = new PlantDatabase();
            db.initDatabase();
        });

        // Weather widget
        async function updateWeatherWidget() {
            const lat = 28.5438;
            const lon = 77.3310;
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=relative_humidity_2m&timezone=auto`;

            try {
                const res = await fetch(url);
                const data = await res.json();
                const weather = data.current_weather;
                const humidity = data.hourly?.relative_humidity_2m?.[0] || 65;
                
                if (weather) {
                    document.querySelector('.weather-temp').textContent = `${Math.round(weather.temperature)}°C`;
                    document.querySelector('.weather-widget div:nth-child(2)').textContent = getWeatherDescription(weather.weathercode);
                    document.querySelector('.weather-widget div:nth-child(3)').textContent = `Humidity: ${humidity}%`;
                }
            } catch (e) {
                document.querySelector('.weather-temp').textContent = "24°C";
                document.querySelector('.weather-widget div:nth-child(2)').textContent = "Weather unavailable";
                document.querySelector('.weather-widget div:nth-child(3)').textContent = "Humidity: 65%";
            }
        }

        function getWeatherDescription(code) {
            const map = {
                0: "Clear sky",
                1: "Mainly clear",
                2: "Partly cloudy",
                3: "Overcast",
                45: "Foggy",
                48: "Depositing rime fog",
                51: "Light drizzle",
                53: "Moderate drizzle",
                55: "Dense drizzle",
                61: "Slight rain",
                63: "Moderate rain",
                65: "Heavy rain",
                80: "Rain showers",
                95: "Thunderstorm"
            };
            return map[code] || "Variable conditions";
        }

        // Initialize weather when DOM is loaded
        document.addEventListener('DOMContentLoaded', function() {
            updateWeatherWidget();
        });