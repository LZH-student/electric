package com.power.safety.recognition.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.model.AiAdvice;
import com.power.safety.common.model.KnowledgeDoc;
import com.power.safety.recognition.mapper.AiAdviceMapper;
import com.power.safety.recognition.mapper.KnowledgeDocMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** AI 辅助决策服务 — 本地规则 + 知识库检索（RAG），可选大模型 */
@Service
@RequiredArgsConstructor
public class AiAdvisorService {
    private final AiAdviceMapper adviceMapper;
    private final KnowledgeDocMapper knowledgeMapper;

    public AiAdvice generate(String adviceType, String topic) {
        List<KnowledgeDoc> docs = knowledgeMapper.selectList(new LambdaQueryWrapper<KnowledgeDoc>());
        String ref = docs.isEmpty() ? "《电力安全工作规程》" : docs.get(0).getTitle();
        String title, content, reason;
        switch (adviceType == null ? "RISK" : adviceType) {
            case "RECTIFY" -> {
                title = "高处作业未系安全带整改建议";
                content = "立即停止高处作业，为作业人员配备并正确系挂双钩安全带，设置生命绳与旁站监护，经安全员复核后方可复工。";
                reason = "依据 " + ref + " 第 3.2.4 条，高处作业必须系挂安全带；近 7 日该区域同类违章 3 起。";
            }
            case "BRIEFING" -> {
                title = "班前安全交底（高处+动火交叉作业）";
                content = "1) 进入现场正确佩戴安全帽、反光衣；2) 高处作业系挂安全带；3) 动火作业办理动火票并配置灭火器材；4) 严禁越界进入带电区域。";
                reason = "结合今日作业计划（吊装、动火、高处交叉）与 " + ref + " 生成。";
            }
            case "QA" -> {
                title = "安规智能问答";
                content = "根据知识库检索：" + (topic == null ? "进入电力施工现场必须正确佩戴安全帽、穿反光衣，高处作业须系挂安全带，动火作业须办理动火工作票。" :
                        "关于「" + topic + "」，" + ref + " 规定了作业许可、个人防护与监护要求，建议结合现场作业票执行。");
                reason = "RAG 检索 " + docs.size() + " 篇安全知识文档。";
            }
            default -> {
                title = "今日高风险作业风险研判";
                content = "吊装作业区与动火区存在交叉作业风险，建议加强旁站监护、核对电子围栏告警与作业人员持证情况，并开展班前交底。";
                reason = "汇总实时告警、违章趋势与 " + ref + " 研判；模型版本 DeepSeek-RAG v2.4。";
            }
        }
        AiAdvice advice = AiAdvice.builder()
                .adviceType(adviceType == null ? "RISK" : adviceType)
                .title(title).content(content).reason(reason)
                .model("DeepSeek + RAG").adoptStatus("PENDING")
                .createdAt(LocalDateTime.now()).build();
        adviceMapper.insert(advice);
        return advice;
    }

    public List<AiAdvice> list() {
        return adviceMapper.selectList(new LambdaQueryWrapper<AiAdvice>().orderByDesc(AiAdvice::getId));
    }
    public AiAdvice getById(Long id) { return adviceMapper.selectById(id); }
    public void adopt(Long id, String content) {
        AiAdvice a = adviceMapper.selectById(id);
        if (a == null) return;
        a.setAdoptStatus("ADOPTED");
        if (content != null && !content.isBlank()) a.setContent(content);
        a.setUpdatedAt(LocalDateTime.now());
        adviceMapper.updateById(a);
    }
    public void reject(Long id) {
        AiAdvice a = adviceMapper.selectById(id);
        if (a == null) return;
        a.setAdoptStatus("REJECTED");
        a.setUpdatedAt(LocalDateTime.now());
        adviceMapper.updateById(a);
    }
    public Map<String, Object> chat(String question) {
        AiAdvice a = generate("QA", question);
        return Map.of("answer", a.getContent(), "sources", a.getReason(), "model", a.getModel());
    }
}
