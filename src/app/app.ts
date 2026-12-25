import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule, MatIconRegistry } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ARCH_FAMILIES,
  ArchFilter,
  BOARDS,
  CODE_EXAMPLES,
  DOC_LINKS,
  FEATURES,
  PIPELINE_STAGES,
  REPOSITORIES,
  WORKFLOW_TABS,
} from './data/sigo-content';

export interface CodeToken {
  text: string;
  kind: 'plain' | 'kw' | 'str' | 'cmt' | 'dir' | 'num' | 'type';
}

const GO_KEYWORDS = new Set([
  'package',
  'import',
  'func',
  'var',
  'const',
  'type',
  'go',
  'for',
  'if',
  'else',
  'return',
  'chan',
  'make',
  'select',
  'defer',
  'range',
]);

const GO_TYPES = new Set([
  'string',
  'int',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'bool',
  'byte',
  'error',
]);

function tokenizeGoLine(line: string): CodeToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//sigo:') || trimmed.startsWith('//go:')) {
    return [{ text: line, kind: 'dir' }];
  }
  if (trimmed.startsWith('//')) {
    return [{ text: line, kind: 'cmt' }];
  }

  const tokens: CodeToken[] = [];
  const regex =
    /(\/\/.*$)|("(?:\\.|[^"\\])*")|(\b0x[0-9a-fA-F_]+\b|\b\d+\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;

  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, idx), kind: 'plain' });
    }

    const text = match[0];
    if (match[1]) {
      tokens.push({ text, kind: 'cmt' });
    } else if (match[2]) {
      tokens.push({ text, kind: 'str' });
    } else if (match[3]) {
      tokens.push({ text, kind: 'num' });
    } else if (match[4]) {
      if (GO_KEYWORDS.has(text)) {
        tokens.push({ text, kind: 'kw' });
      } else if (GO_TYPES.has(text)) {
        tokens.push({ text, kind: 'type' });
      } else {
        tokens.push({ text, kind: 'plain' });
      }
    }
    lastIndex = idx + text.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), kind: 'plain' });
  }

  return tokens.length > 0 ? tokens : [{ text: ' ', kind: 'plain' }];
}

@Component({
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatSnackBarModule,
    MatTabsModule,
    MatToolbarModule,
    MatTooltipModule,
  ],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly snackBar = inject(MatSnackBar);

  protected readonly pipelineStages = PIPELINE_STAGES;
  protected readonly codeExamples = CODE_EXAMPLES;
  protected readonly features = FEATURES;
  protected readonly archFamilies = ARCH_FAMILIES;
  protected readonly boards = BOARDS;
  protected readonly workflowTabs = WORKFLOW_TABS;
  protected readonly repositories = REPOSITORIES;
  protected readonly docLinks = DOC_LINKS;

  protected readonly activeExampleIndex = signal(0);
  protected readonly selectedArch = signal<ArchFilter>('all');
  protected readonly activeWorkflowIndex = signal(0);

  protected readonly tokenizedExamples = CODE_EXAMPLES.map((example) =>
    example.code.split('\n').map((line) => tokenizeGoLine(line)),
  );

  protected readonly filteredBoards = computed(() => {
    const filter = this.selectedArch();
    if (filter === 'all') {
      return this.boards;
    }
    return this.boards.filter((board) => board.archs.includes(filter));
  });

  constructor() {
    const iconRegistry = inject(MatIconRegistry);
    iconRegistry.setDefaultFontSetClass('material-symbols-rounded');
  }

  protected onArchChange(value: ArchFilter | undefined): void {
    this.selectedArch.set(value ?? 'all');
  }

  protected copyText(label: string, text: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    this.snackBar.open(`Copied ${label} to clipboard`, undefined, {
      duration: 2000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
    });
  }
}
