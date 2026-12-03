import { useState } from 'react';

/* ============================================================
   Страница: Project Workspace
   ============================================================ */

export function ProjectWorkspace() {
  const [projects, setProjects] = useState<Array<{ id: string; name: string; description: string }>>([]);
  const [newProjectName, setNewProjectName] = useState('');

  const addProject = () => {
    if (!newProjectName.trim()) return;
    setProjects([...projects, { id: `proj_${Date.now()}`, name: newProjectName, description: '' }]);
    setNewProjectName('');
  };

  return (
    <div className="page project-workspace">
      <div className="page-header">
        <h1>Project Workspace</h1>
        <p>Рабочие пространства проектов</p>
      </div>

      <div className="project-header">
        <h3>Проекты ({projects.length})</h3>
        <div className="project-input">
          <input
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Название проекта"
            className="input"
          />
          <button className="btn btn-primary" onClick={addProject}>
            Создать проект
          </button>
        </div>
      </div>

      <div className="projects-list">
        {projects.length === 0 && (
          <div className="empty-state small">
            Нет проектов. Создайте первый проект выше.
          </div>
        )}
        {projects.map((project) => (
          <div key={project.id} className="project-card">
            <div className="project-card-header">
              <h4>{project.name}</h4>
            </div>
            <div className="project-card-content">
              <p>{project.description || 'Описание проекта отсутствует'}</p>
              <div className="project-card-actions">
                <button className="btn btn-secondary btn-sm">Открыть рабочее пространство</button>
                <button className="btn btn-secondary btn-sm">Назначить агентов</button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="project-info">
        <h3>Возможности рабочих пространств</h3>
        <ul>
          <li>Изоляция проектов друг от друга</li>
          <li>Назначение конкретных агентов к проекту</li>
          <li>Общий контекст и база знаний внутри проекта</li>
          <li>Отслеживание прогресса по задачам проекта</li>
        </ul>
      </div>
    </div>
  );
}
