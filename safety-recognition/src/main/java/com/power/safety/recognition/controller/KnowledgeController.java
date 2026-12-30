package com.power.safety.recognition.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.model.KnowledgeDoc;
import com.power.safety.common.model.Result;
import com.power.safety.recognition.mapper.KnowledgeDocMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDateTime;
import java.util.List;

/** 安全知识库（RAG 知识底座） */
@RestController
@RequestMapping("/api/knowledge/docs")
@RequiredArgsConstructor
public class KnowledgeController {
    private final KnowledgeDocMapper mapper;
    @GetMapping
    public Result<List<KnowledgeDoc>> list() {
        return Result.ok(mapper.selectList(new LambdaQueryWrapper<KnowledgeDoc>().orderByDesc(KnowledgeDoc::getId)));
    }
    @PostMapping
    public Result<KnowledgeDoc> create(@RequestBody KnowledgeDoc doc) {
        doc.setCreatedAt(LocalDateTime.now());
        mapper.insert(doc);
        return Result.ok(doc);
    }
    @PutMapping("/{id}")
    public Result<String> update(@PathVariable Long id, @RequestBody KnowledgeDoc doc) {
        doc.setId(id);
        mapper.updateById(doc);
        return Result.ok("文档已更新");
    }
    @DeleteMapping("/{id}")
    public Result<String> delete(@PathVariable Long id) {
        mapper.deleteById(id);
        return Result.ok("文档已删除");
    }
}
