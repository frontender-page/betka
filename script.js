/**
 * PRO WEB IDE ENGINE v3.0
 * Developer: Kirill Zubik (Architect)
 */

const IDE = {
    editor: null,
    models: {},
    activeFile: 'index.html',
    pyodide: null,
    
    // Изначальный проект
    project: {
        'index.html': { lang: 'html', content: '<!-- Пиши здесь свой HTML -->\n<div class="app">\n  <h1>Hello Kirill!</h1>\n  <button onclick="greet()">Click me</button>\n</div>' },
        'style.css': { lang: 'css', content: 'body { background: #121212; color: #00ff00; text-align: center; font-family: sans-serif; }\nh1 { margin-top: 50px; }' },
        'main.js': { lang: 'javascript', content: 'function greet() {\n  console.log("Кнопка нажата!");\n  alert("JS работает!");\n}' },
        'script.py': { lang: 'python', content: 'import sys\nprint("Python запущен!")\nprint(f"Версия: {sys.version}")\n\nfor i in range(5):\n    print(f"Цикл: {i}")' }
    },

    init() {
        this.setupMonaco();
        this.setupTerminal();
        this.loadPython();
        this.bindEvents();
    },

    setupMonaco() {
        require.config({ paths: { 'vs': 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' }});
        require(['vs/editor/editor.main'], () => {
            // Регистрация моделей для каждого файла
            for (let name in this.project) {
                const file = this.project[name];
                this.models[name] = monaco.editor.createModel(file.content, file.lang);
            }

            // Создание редактора
            this.editor = monaco.editor.create(document.getElementById('editor-container'), {
                model: this.models[this.activeFile],
                theme: 'vs-dark',
                fontSize: 14,
                automaticLayout: true,
                cursorSmoothCaretAnimation: "on",
                cursorBlinking: "expand",
                minimap: { enabled: true },
                bracketPairColorization: { enabled: true },
                formatOnPaste: true,
                autoClosingBrackets: 'always',
                autoClosingQuotes: 'always',
                suggestOnTriggerCharacters: true
            });

            this.renderFileTree();
            this.updateTabs();
            this.updatePreview();

            // Отслеживание курсора
            this.editor.onDidChangeCursorPosition(e => {
                document.getElementById('cursorPos').textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`;
            });

            // Авто-обновление превью при вводе
            this.editor.onDidChangeModelContent(() => {
                if (['html', 'css', 'javascript'].includes(this.project[this.activeFile].lang)) {
                    this.updatePreview();
                }
            });
        });
    },

    setupTerminal() {
        const termBody = document.getElementById('terminal-body');
        
        // Перехват console.log
        const oldLog = console.log;
        const oldError = console.error;

        console.log = (...args) => {
            this.appendLog(args.join(' '), 'info');
            oldLog.apply(console, args);
        };

        console.error = (...args) => {
            this.appendLog(args.join(' '), 'error');
            oldError.apply(console, args);
        };

        window.onerror = (msg, url, line) => {
            this.appendLog(`Error: ${msg} at line ${line}`, 'error');
        };
    },

    appendLog(msg, type) {
        const termBody = document.getElementById('terminal-body');
        const line = document.createElement('div');
        line.className = `log-entry ${type}`;
        const time = new Date().toLocaleTimeString().split(' ')[0];
        line.innerHTML = `<span style="color: #555">[${time}]</span> ${msg}`;
        termBody.appendChild(line);
        termBody.scrollTop = termBody.scrollHeight;
    },

    async loadPython() {
        this.appendLog("System: Загрузка Python движка (Pyodide)...", "system");
        try {
            const script = document.createElement('script');
            script.src = "https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js";
            document.head.appendChild(script);
            
            script.onload = async () => {
                this.pyodide = await loadPyodide({
                    stdout: (text) => this.appendLog(text, 'info'),
                    stderr: (text) => this.appendLog(text, 'error')
                });
                this.appendLog("System: Python 3.11 успешно инициализирован.", "system");
                document.getElementById('status').textContent = "Python Ready";
            };
        } catch (e) {
            this.appendLog("System: Ошибка загрузки Python.", "error");
        }
    },

    renderFileTree() {
        const tree = document.getElementById('fileTree');
        tree.innerHTML = '';
        for (let name in this.models) {
            const div = document.createElement('div');
            div.className = `file-item ${this.activeFile === name ? 'active' : ''}`;
            let icon = 'fa-file-code';
            if (name.endsWith('.html')) icon = 'fa-brands fa-html5';
            if (name.endsWith('.css')) icon = 'fa-brands fa-css3';
            if (name.endsWith('.js')) icon = 'fa-brands fa-js';
            if (name.endsWith('.py')) icon = 'fa-brands fa-python';
            
            div.innerHTML = `<i class="${icon}"></i> ${name}`;
            div.onclick = () => this.switchFile(name);
            tree.appendChild(div);
        }
    },

    updateTabs() {
        const bar = document.getElementById('tabsBar');
        bar.innerHTML = '';
        const tab = document.createElement('div');
        tab.className = 'tab active';
        tab.innerHTML = `<span>${this.activeFile}</span> <i class="fa-solid fa-xmark"></i>`;
        bar.appendChild(tab);
        
        document.getElementById('breadcrumbs').textContent = `project > src > ${this.activeFile}`;
        document.getElementById('langName').textContent = this.project[this.activeFile].lang.toUpperCase();
    },

    switchFile(name) {
        this.activeFile = name;
        this.editor.setModel(this.models[name]);
        this.renderFileTree();
        this.updateTabs();
    },

    updatePreview() {
        const frame = document.getElementById('live-frame');
        const html = this.models['index.html'].getValue();
        const css = this.models['style.css'].getValue();
        const js = this.models['main.js'].getValue();

        const combined = `
            <!DOCTYPE html>
            <html>
                <head>
                    <style>${css}</style>
                </head>
                <body>
                    ${html}
                    <script>
                        // Перехват логов внутри iframe
                        console.log = function() {
                            window.parent.console.log.apply(window.parent.console, arguments);
                        };
                        window.onerror = function(m, u, l) {
                            window.parent.console.error("Iframe Error: " + m + " at line " + l);
                        };
                        ${js}
                    </script>
                </body>
            </html>
        `;
        frame.srcdoc = combined;
    },

    async runPython() {
        if (!this.pyodide) {
            this.appendLog("Python еще загружается, подожди...", "warn");
            return;
        }
        this.appendLog("Running Python script...", "system");
        const code = this.editor.getValue();
        try {
            await this.pyodide.runPythonAsync(code);
        } catch (err) {
            this.appendLog(err.message, "error");
        }
    },

    bindEvents() {
        // Кнопка запуска
        document.getElementById('masterRun').onclick = () => {
            const lang = this.project[this.activeFile].lang;
            if (lang === 'python') {
                this.runPython();
            } else {
                this.updatePreview();
                this.appendLog("Live Preview updated.", "system");
            }
        };

        // Очистка терминала
        document.getElementById('clearTerm').onclick = () => {
            document.getElementById('terminal-body').innerHTML = '';
        };

        // Открытие в новой вкладке
        document.getElementById('externalView').onclick = () => {
            const win = window.open();
            win.document.write(document.getElementById('live-frame').srcdoc);
            win.document.close();
        };

        // Переключение вкладок терминала
        document.querySelectorAll('.panel-tab').forEach(tab => {
            tab.onclick = (e) => {
                document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
            };
        });
    }
};

// Запуск
IDE.init();