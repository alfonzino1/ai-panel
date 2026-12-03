import { useState } from 'react';

/* ============================================================
   Страница: Learning Center
   ============================================================ */

export function LearningCenter() {
  const [plans, setPlans] = useState<Array<{ id: string; title: string; modules: number }>>([]);
  const [newPlanTitle, setNewPlanTitle] = useState('');

  const addPlan = () => {
    if (!newPlanTitle.trim()) return;
    setPlans([...plans, { id: `plan_${Date.now()}`, title: newPlanTitle, modules: 0 }]);
    setNewPlanTitle('');
  };

  return (
    <div className="page learning-center">
      <div className="page-header">
        <h1>Learning Center</h1>
        <p>Учебные программы и практические задания</p>
      </div>

      <div className="learning-header">
        <h3>Учебные планы ({plans.length})</h3>
        <div className="plan-input">
          <input
            type="text"
            value={newPlanTitle}
            onChange={(e) => setNewPlanTitle(e.target.value)}
            placeholder="Название учебного плана"
            className="input"
          />
          <button className="btn btn-primary" onClick={addPlan}>
            Создать план
          </button>
        </div>
      </div>

      <div className="learning-plans-list">
        {plans.length === 0 && (
          <div className="empty-state small">
            Нет учебных планов. Создайте первый план выше.
          </div>
        )}
        {plans.map((plan) => (
          <div key={plan.id} className="learning-plan-card">
            <div className="learning-plan-header">
              <h4>{plan.title}</h4>
              <span className="plan-modules">{plan.modules} модулей</span>
            </div>
            <div className="learning-plan-content">
              <p>Учебный план для изучения с участием AI-агентов.</p>
              <div className="learning-plan-actions">
                <button className="btn btn-secondary btn-sm">Добавить модуль</button>
                <button className="btn btn-secondary btn-sm">Назначить агенту</button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="learning-info">
        <h3>Как работает обучение</h3>
        <ul>
          <li>Создайте учебный план с модулями</li>
          <li>Назначьте модули агентам (Teacher, Mentor)</li>
          <li>Агенты создают уроки и задания</li>
          <li>Отслеживайте прогресс выполнения</li>
        </ul>
      </div>
    </div>
  );
}
