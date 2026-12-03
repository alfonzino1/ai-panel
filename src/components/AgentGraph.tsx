import { useState, useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

/* ============================================================
   Компонент: AgentGraph — визуализация графа связей агентов
   ============================================================ */

export function AgentGraph() {
  const { agents, connectionState } = useAppStore((s) => ({
    agents: s.agents,
    connectionState: s.connectionState,
  }));
  const svgRef = useRef<SVGSVGElement>(null);
  const [nodes, setNodes] = useState<Array<{ id: string; x: number; y: number; agent: any }>>([]);

  useEffect(() => {
    // Располагаем агентов по кругу
    const centerX = 200;
    const centerY = 150;
    const radius = 120;
    const nodeList = agents.map((agent, index) => {
      const angle = (index / agents.length) * 2 * Math.PI;
      return {
        id: agent.id,
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
        agent,
      };
    });
    setNodes(nodeList);
  }, [agents]);

  if (!svgRef.current) return null;

  // Рисуем линии связи между всеми агентами (полный граф)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    // Очищаем существующие линии
    const existingLines = svg.querySelectorAll('.connection-line');
    existingLines.forEach((line) => line.remove());

    // Рисуем линии между всеми парами агентов
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', nodes[i].x.toString());
        line.setAttribute('y1', nodes[i].y.toString());
        line.setAttribute('x2', nodes[j].x.toString());
        line.setAttribute('y2', nodes[j].y.toString());
        line.setAttribute('stroke', '#333333');
        line.setAttribute('stroke-width', '1');
        line.setAttribute('opacity', '0.3');
        line.setAttribute('class', 'connection-line');
        svg.insertBefore(line, svg.firstChild);
      }
    }
  }, [nodes]);

  return (
    <div className="agent-graph-container">
      <h3>Граф агентов</h3>
      <div className="agent-graph-wrapper">
        <svg ref={svgRef} width="400" height="300" className="agent-graph-svg">
          {nodes.map((node) => (
            <g key={node.id} className="agent-node-group">
              <circle
                cx={node.x}
                cy={node.y}
                r={20}
                fill={connectionState.status === 'connected' ? '#3b82f6' : '#666666'}
                stroke="#ffffff"
                strokeWidth="2"
                className="agent-node"
              />
              <text
                x={node.x}
                y={node.y + 5}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="10"
                fontFamily="sans-serif"
                className="agent-node-label"
              >
                {node.agent.name.substring(0, 8)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="agent-graph-legend">
        {agents.map((a) => (
          <span key={a.id} className="legend-item">
            <span className="legend-dot" style={{ backgroundColor: connectionState.status === 'connected' ? '#3b82f6' : '#666666' }}></span>
            {a.name}
          </span>
        ))}
      </div>
    </div>
  );
}
