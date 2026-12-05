# RALLY 26

Simulador de rally para navegador desenvolvido com React, TypeScript, Three.js e Vite. O projeto inclui terrenos e pistas procedurais, física de veículo e suspensão, diferentes superfícies, clima dinâmico, vegetação, efeitos visuais e interface em português.

## Como executar

### Pré-requisitos

- Node.js compatível com Vite 7 (20.19+ ou 22.12+)
- npm

### Instalação e execução

```bash
npm ci
npm run dev
```

Abra o endereço local informado pelo Vite no terminal.

### Build de produção

```bash
npm run build
npm run preview
```

Os arquivos de produção são gerados em `dist/`.

## Controles

| Tecla | Ação |
| --- | --- |
| `W` / `↑` | Acelerar |
| `S` / `↓` | Frear / ré |
| `A`, `D` / `←`, `→` | Direção |
| `Espaço` | Freio de mão |
| `R` | Voltar à pista |
| `C` | Alternar câmera |
| `+` / `-` | Ajustar distância da câmera |
| `T` | Alternar clima |
| `G` | Ativar/desativar assistências |
| `M` | Ativar/desativar som |
| `V` | Exibir revisão dos agentes |
| `H` | Ocultar/exibir HUD |
| `Esc` / `P` | Pausar |

## Estrutura do projeto

```text
RALLY-26/
├── docs/images/        # Imagens e materiais de documentação
├── scripts/            # Scripts de diagnóstico e testes do projeto
├── src/
│   ├── game/           # Mundo, física, clima, terreno e renderização
│   ├── utils/          # Utilitários da interface
│   ├── App.tsx         # Interface, menus e HUD
│   ├── index.css       # Estilos globais
│   └── main.tsx        # Entrada da aplicação React
├── index.html          # Documento HTML principal
├── package.json        # Dependências e comandos npm
├── tsconfig.json       # Configuração do TypeScript
└── vite.config.ts      # Configuração do Vite
```

## Validação

```bash
npx tsc --noEmit
npm run build
```

## Prévia das texturas

![Prévia das texturas procedurais](docs/images/texture-preview.png)
