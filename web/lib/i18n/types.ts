export interface I18nMessages {
  shell: {
    topbar: {
      chat: string
      knowledge: string
      feed: string
      workflow: string
      writing: string
      agents: string
      design: string
      search: string
      settings: string
    }
    statusBar: {
      connected: string
    }
    commandPalette: {
      placeholder: string
      noResults: string
    }
    dockviewSidebar: {
      dragToSplit: string
      settings: string
    }
  }
  sidebar: {
    expand: string
    collapse: string
    chat: {
      title: string
      conversations: string
      allSessions: string
      agents: string
    }
    knowledge: {
      title: string
      browse: string
      files: string
      graph: string
      search: string
      vaults: string
      defaultVault: string
    }
    feed: {
      title: string
      folders: string
      allArticles: string
      unread: string
      starred: string
    }
    workflow: {
      title: string
      nodes: string
      triggers: string
      dataSources: string
      aiProcessing: string
      transforms: string
    }
    writing: {
      title: string
      documents: string
      allDocuments: string
      templates: string
    }
    agents: {
      title: string
      manage: string
      allAgents: string
      orgChart: string
    }
  }
  settings: {
    categories: {
      general: string
      aiModel: string
      skills: string
      appearance: string
      shortcuts: string
    }
    ariaLabel: string
    general: {
      title: string
      language: string
      languageDesc: string
      startup: string
      startupDesc: string
      restoreLastSession: string
      newSession: string
    }
    aiModel: {
      piRuntime: string
      runtime: string
      runtimeDesc: string
      ready: string
      defaultProvider: string
      defaultProviderDesc: string
      builtIn: string
      model: string
      modelTitle: string
      modelDesc: string
      customModel: string
      apiKey: string
      apiKeyDesc: string
      apiBaseUrl: string
      apiBaseUrlDesc: string
      showApiKey: string
      hideApiKey: string
      reasoning: string
      thinkingLevel: string
      thinkingLevelDesc: string
      low: string
      lowDesc: string
      medium: string
      mediumDesc: string
      high: string
      highDesc: string
      performance: string
      reduceContext: string
      reduceContextDesc: string
      contextSavingDesc: string
      toolDescriptions: string
      toolResults: string
      shorterReplies: string
      connection: string
      testConnection: string
      testConnectionDesc: string
      testConnectionBtn: string
      noModel: string
      apiKeyRequired: string
      connectionSuccess: string
      clear: string
    }
    skills: {
      title: string
    }
    appearance: {
      title: string
    }
    shortcuts: {
      title: string
    }
  }
  chat: {
    input: {
      placeholder: string
      send: string
      stop: string
      safe: string
      ask: string
      allowAll: string
    }
    unknownPanel: string
    permission: {
      required: string
      arguments: string
      alwaysAllow: string
      allowOnce: string
      deny: string
    }
  }
  knowledge: {
    fileTree: Record<string, never>
    graphView: Record<string, never>
    searchBar: {
      placeholder: string
    }
    workspacePicker: Record<string, never>
    backlinks: Record<string, never>
  }
  feed: {
    subscribeDialog: {
      addUrl: string
      importOpml: string
      feedUrl: string
      feedUrlPlaceholder: string
      feedUrlDesc: string
      folder: string
      folderPlaceholder: string
      cancel: string
      adding: string
      subscribe: string
      importedCount: string
      failedCount: string
      done: string
      clickToSelectFile: string
      importingFeeds: string
      importing: string
      import: string
      failedToAdd: string
      importFailed: string
    }
    settingsModal: {
      title: string
      rsshubBaseUrl: string
      rsshubDesc: string
      cancel: string
      saved: string
      saving: string
      save: string
    }
    sourceList: {
      feeds: string
      allArticles: string
      today: string
      unread: string
      starred: string
      podcasts: string
      searchPlaceholder: string
      addFeed: string
      settings: string
      noFeeds: string
      addFeedButton: string
      refreshFeed: string
      removeFeed: string
      renameFeed: string
      feedCount: string
    }
    articleList: {
      articles: string
      latestMode: string
      digestMode: string
      noArticles: string
      addFeedHint: string
      yesterday: string
      daysAgo: string
      untitled: string
      new: string
      updated: string
    }
    articleReader: {
      selectArticle: string
      chooseArticleHint: string
      couldNotExtract: string
      fetchFailed: string
      updated: string
      original: string
      starred: string
      star: string
      fetched: string
      fullContent: string
      showImages: string
      noImages: string
      exitFocus: string
      focus: string
      playAudio: string
    }
    podcastPlayer: Record<string, never>
  }
  workflow: {
    nodePalette: {
      nodes: string
      triggers: string
      dataSources: string
      aiProcessing: string
      transforms: string
      flowControl: string
      storage: string
      notifications: string
    }
    workflowList: {
      workflows: string
      noWorkflows: string
      newWorkflow: string
      workflowName: string
      add: string
      on: string
      run: string
    }
    nodeConfig: {
      configure: string
      nodeType: string
      label: string
      configuration: string
      rawConfig: string
      select: string
      cronExpression: string
      feedUrl: string
      url: string
      method: string
      headers: string
      body: string
      requestBody: string
      directoryPath: string
      filePattern: string
      searchQuery: string
      maxResults: string
      maxLength: string
      style: string
      targetLang: string
      categories: string
      entityTypes: string
      systemPrompt: string
      temperature: string
      filterCondition: string
      deduplicateByField: string
      template: string
      targetFormat: string
      itemsSource: string
      maxIterations: string
      conditionExpression: string
      durationMs: string
      vaultId: string
      savePath: string
      outputPath: string
      frontmatter: string
      exportFormat: string
      destination: string
      webhookUrl: string
      message: string
      botToken: string
      chatId: string
      to: string
      subject: string
      emailBody: string
      level: string
    }
    executionLog: {
      title: string
      all: string
      running: string
      completed: string
      failed: string
      noLogs: string
      runHint: string
    }
    editorCanvas: {
      selectWorkflow: string
      createOrSelect: string
      zoomOut: string
      zoomIn: string
      fitToView: string
      autoLayout: string
      layout: string
      deleteNode: string
      delete: string
      dragHint: string
      nodeCount: string
      connectionCount: string
    }
    flowList: Record<string, never>
  }
  writing: {
    aiChat: {
      title: string
      clearChat: string
      askForHelp: string
      aiHelpDesc: string
      suggestions: string[]
      you: string
      ai: string
      thinking: string
      inputPlaceholder: string
    }
    editor: {
      noDocument: string
      selectDocumentHint: string
      untitled: string
      bold: string
      italic: string
      heading: string
      list: string
      code: string
      link: string
      wordCount: string
      saving: string
      saved: string
      error: string
      startWriting: string
    }
    outline: {
      outline: string
      noDocument: string
      addHeadingsHint: string
      addHeading: string
      sectionTitle: string
      add: string
      newSection: string
      moveUp: string
      moveDown: string
      addChild: string
      remove: string
    }
    templatePicker: {
      templates: string
      noTemplates: string
      templatesHint: string
    }
    page: {
      documents: string
      documentName: string
      add: string
      noDocuments: string
      newDocument: string
      showAiChat: string
    }
  }
  agents: {
    page: {
      title: string
      newAgent: string
      noAgents: string
      createFirstAgent: string
      view: string
      reportsToCeo: string
    }
    detail: {
      pause: string
      resume: string
      tabs: {
        overview: string
        instructions: string
        skills: string
        memory: string
        mcp: string
        settings: string
      }
      overview: {
        agentId: string
        displayName: string
        model: string
        mode: string
        billing: string
        maxConcurrentSessions: string
        budget: string
        unlimited: string
        autoApprove: string
        cliPassthrough: string
        cooldown: string
        failureThreshold: string
        created: string
        updated: string
        reportsTo: string
        yes: string
        no: string
      }
      instructions: {
        title: string
        addFile: string
        noFiles: string
        save: string
        saving: string
        placeholder: string
        selectFile: string
        entry: string
      }
      skills: {
        title: string
        count: string
        noSkills: string
        system: string
      }
      memory: {
        add: string
        key: string
        value: string
        cancel: string
        save: string
        noMemories: string
        layerOperating: string
        layerLongTerm: string
        layerEpisodic: string
      }
      mcp: {
        title: string
        enable: string
        servers: string
        save: string
        saving: string
      }
      settings: {
        specialistType: string
        noneGeneral: string
        model: string
        maxConcurrentSessions: string
        cooldownSeconds: string
        monthlyBudget: string
        autoApprove: string
        cliPassthrough: string
        save: string
        saving: string
      }
    }
    createDialog: {
      createAgent: string
      name: string
      namePlaceholder: string
      role: string
      icon: string
      reportsTo: string
      noneAutonomous: string
      advancedSettings: string
      model: string
      billing: string
      maxSessions: string
      budget: string
      autoApprove: string
      cancel: string
      create: string
      nameRequired: string
      agentName: string
      createFailed: string
    }
  }
  design: {
    advancedMode: Record<string, never>
    browserPanel: Record<string, never>
    changesPanel: Record<string, never>
    createProject: Record<string, never>
    dataJobsTab: Record<string, never>
    dataPanel: Record<string, never>
    editorLayout: Record<string, never>
    editorTopbar: Record<string, never>
    filesPanel: Record<string, never>
    projectCard: Record<string, never>
    renderPanel: Record<string, never>
  }
  common: {
    collapse: string
    expand: string
    cancel: string
    save: string
    saved: string
    saving: string
    error: string
    loading: string
    delete: string
    add: string
    edit: string
    close: string
    done: string
  }
  onboarding: {
    editLayout: string
    dismiss: string
  }
}
