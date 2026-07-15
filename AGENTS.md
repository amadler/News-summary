# Agent Workflow Rules

## 1. Każdy ficzer w nowym oknie kontekstu
Każda jednostka pracy (feature, task, bugfix) jest realizowana w osobnym,
izolowanym oknie kontekstu agenta. Nie kumulujemy zadań w jednej sesji.

## 2. Każdy epic na nowej gałęzi
- Każdy epic (lub feature) zaczyna się od nowej gałęzi z `master`
- Branch naming: `epic/<krotka-nazwa>` lub `feature/<krotka-nazwa>`
- Po zakończeniu epica: PR → review → merge do `master`
- Commity: małe, atomowe, z opisowym komunikatem

## 3. Backlog i Changelog

### BACKLOG.md
Plik na bieżące i planowane zadania. Struktura:

```markdown
# Backlog

## Doing
- [ ] Zadanie 1 — kto robi, w której gałęzi

## Todo (priorytetowo)
- [ ] Zadanie A — opis
- [ ] Zadanie B — opis

## Done (ostatnie 7 dni)
- [x] Zadanie skończone — data
```

### CHANGELOG.md
Plik śledzący zmiany w projekcie. Struktura:

```markdown
# Changelog

## [Unreleased]
### Added
- Nowy ficzer X

### Changed
- Modyfikacja Y

### Fixed
- Bug Z
```

## 4. Proces pracy

```mermaid
flowchart LR
    A[Backlog: zaplanuj] --> B[Nowa gałąź z master]
    B --> C[Implementacja w nowym kontekście]
    C --> D[Testy]
    D --> E[Commit + PR]
    E --> F[Review + merge do master]
    F --> G[Update Backlog + Changelog]
    G --> H[Czy następny task?]
    H -->|Tak| A
    H -->|Nie| I[Done]
```

## 5. Zasady
- Nie modyfikuj kodu poza zakresem zadania
- Nie merguj bez review (nawet własnego — sprawdź diff)
- Aktualizuj BACKLOG.md i CHANGELOG.md po każdym zamkniętym zadaniu
- Jeśli zadanie wymaga zmiany planu → wróć do Architect mode