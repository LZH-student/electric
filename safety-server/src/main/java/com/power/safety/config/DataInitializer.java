package com.power.safety.config;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.model.*;
import com.power.safety.recognition.mapper.AiAdviceMapper;
import com.power.safety.recognition.mapper.KnowledgeDocMapper;
import com.power.safety.recognition.mapper.ViolationRuleMapper;
import com.power.safety.user.mapper.SysTeamMapper;
import com.power.safety.user.mapper.SysUserMapper;
import com.power.safety.user.mapper.WorkerMapper;
import com.power.safety.video.mapper.CameraMapper;
import com.power.safety.alert.mapper.ViolationAlertMapper;
import com.power.safety.alert.mapper.WorkOrderMapper;
import com.power.safety.alert.mapper.WorkOrderLogMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Random;

/** 演示数据初始化 — 六类角色账号、10 路摄像头、规则库、知识库、历史告警与工单 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {
    private final SysUserMapper userMapper;
    private final SysTeamMapper teamMapper;
    private final WorkerMapper workerMapper;
    private final CameraMapper cameraMapper;
    private final ViolationRuleMapper ruleMapper;
    private final KnowledgeDocMapper knowledgeMapper;
    private final ViolationAlertMapper alertMapper;
    private final WorkOrderMapper orderMapper;
    private final WorkOrderLogMapper logMapper;
    private final AiAdviceMapper adviceMapper;

    @Override
    public void run(String... args) {
        if (userMapper.selectCount(null) > 0) {
            log.info("演示数据已存在，跳过初始化");
            return;
        }
        initUsers(); initTeams(); initWorkers(); initCameras();
        initRules(); initKnowledge(); initHistory(); initAdvice();
        log.info("演示数据初始化完成");
    }

    private void initUsers() {
        Object[][] users = {
            {"admin","admin123","系统管理员","ADMIN"},
            {"owner","123456","李业主","OWNER"},
            {"manager","123456","张安全","MANAGER"},
            {"supervisor","123456","王监理","SUPERVISOR"},
            {"regulator","123456","赵安监","REGULATOR"},
            {"worker","123456","刘班组","WORKER"}
        };
        for (Object[] u : users) {
            userMapper.insert(SysUser.builder().username((String)u[0]).password((String)u[1])
                    .realName((String)u[2]).role((String)u[3]).status(1)
                    .createdAt(LocalDateTime.now()).build());
        }
    }
    private void initTeams() {
        String[][] teams = {
            {"高处作业一班","施工一标段","李明"},{"架子工班","施工一标段","赵刚"},
            {"起重安装班","施工二标段","王强"},{"电气焊班","施工二标段","孙磊"},
            {"电气试验班","电气安装标","陈伟"},{"综合施工班","综合标","吴斌"}
        };
        for (String[] t : teams) teamMapper.insert(SysTeam.builder()
                .name(t[0]).unit(t[1]).leader(t[2]).createdAt(LocalDateTime.now()).build());
    }
    private void initWorkers() {
        String[][] ws = {
            {"李明","高处作业","特种作业证-T4101","IN"},{"赵刚","架子工","特种作业证-T4102","IN"},
            {"王强","起重信号司索","特种作业证-Q2001","IN"},{"孙磊","电焊工","特种作业证-E1003","IN"},
            {"陈伟","电气试验","特种作业证-D5002","IN"},{"刘洋","土建施工","","IN"},
            {"周涛","电缆敷设","","OUT"}
        };
        long id = 1;
        for (String[] w : ws) {
            workerMapper.insert(Worker.builder().name(w[0]).trade(w[1]).certNo(w[2])
                    .certExpire(LocalDate.now().plusMonths(8)).entryStatus(w[3])
                    .teamId(id++).createdAt(LocalDateTime.now()).build());
        }
    }
    private void initCameras() {
        Object[][] cs = {
            {"CAM-A03","高处作业面 A-03","高处作业面","高处作业","RTSP","未戴安全帽"},
            {"CAM-B01","吊装作业区 B-01","吊装作业区","吊装区","GB28181","未穿反光衣"},
            {"CAM-C02","动火作业区 C-02","动火作业区","动火区","ONVIF","违规动火/吸烟"},
            {"CAM-D01","施工现场出入口 D-01","出入口","出入口","RTSP","未戴安全帽"},
            {"CAM-B05","主变区 B-05","主变区","带电区域","ONVIF","越界进入带电区域"},
            {"CAM-A01","高处作业面 A-01","高处作业面","高处作业","RTSP","高处未系安全带"},
            {"CAM-E01","有限空间 E-01","有限空间","电缆隧道","GB28181","监护人员离岗"},
            {"CAM-D06","临时用电区 D-06","临时用电区","临电","RTSP","未戴绝缘手套"},
            {"CAM-F03","材料堆场 F-03","材料堆场","材料堆场","RTMP","人员聚集超员"},
            {"CAM-E07","材料堆场 E-07","材料堆场","材料堆场","RTMP","作业中使用手机"}
        };
        for (Object[] c : cs) {
            cameraMapper.insert(Camera.builder().code((String)c[0]).name((String)c[1])
                    .area((String)c[2]).pointType((String)c[3]).protocol((String)c[4])
                    .rtspUrl("rtsp://127.0.0.1:554/live/" + c[0])
                    .streamUrl("").online("CAM-E07".equals(c[0]) ? 0 : 1)
                    .aiEnabled(1).quality("正常").demoViolation((String)c[5])
                    .lastOnline(LocalDateTime.now()).createdAt(LocalDateTime.now()).build());
        }
    }
    private void initRules() {
        Object[][] rs = {
            {"未戴安全帽","MAJOR","0.85","全区域"},{"高处未系安全带","MAJOR","0.88","高处作业面"},
            {"越界进入带电区域","MAJOR","0.90","主变区"},{"违规动火/吸烟","MAJOR","0.85","动火作业区"},
            {"未穿反光衣","SERIOUS","0.82","全区域"},{"监护人员离岗","SERIOUS","0.80","有限空间"},
            {"作业中使用手机","GENERAL","0.85","全区域"}
        };
        for (Object[] r : rs) ruleMapper.insert(ViolationRule.builder()
                .violationType((String)r[0]).alarmLevel((String)r[1])
                .threshold(new BigDecimal((String)r[2])).area((String)r[3])
                .enabled(1).description("AI 目标检测 + 姿态估计 + 大模型二次研判")
                .createdAt(LocalDateTime.now()).build());
    }
    private void initKnowledge() {
        Object[][] ks = {
            {"《电力安全工作规程》线路部分","安规条文","进入作业现场必须正确佩戴安全帽、穿反光衣；高处作业应系挂安全带，设专人监护。"},
            {"《电力安全工作规程》变电部分","安规条文","带电区域应设置围栏与警示标志，严禁无证人员越界进入；动火作业须办理动火工作票。"},
            {"高处坠落典型事故案例","事故案例","某变电站构架组立作业因未系安全带发生坠落，教训：高处作业必须双钩安全带高挂低用。"},
            {"安全帽佩戴整改标准","整改标准","帽衬完好、下颚带系紧、帽壳无破损，作业前由班组长逐人检查确认。"}
        };
        for (Object[] k : ks) knowledgeMapper.insert(KnowledgeDoc.builder()
                .title((String)k[0]).category((String)k[1]).content((String)k[2])
                .createdAt(LocalDateTime.now()).build());
    }
    private void initHistory() {
        Random rnd = new Random();
        String[] types = {"未戴安全帽","未穿反光衣","高处未系安全带","违规动火/吸烟","越界进入带电区域","作业中使用手机"};
        String[] areas = {"高处作业面","吊装作业区","动火作业区","主变区","出入口","有限空间"};
        String[] statuses = {"PENDING","PROCESSING","REVIEWING","CLOSED"};
        for (int i = 0; i < 45; i++) {
            int daysAgo = rnd.nextInt(7);
            LocalDateTime ts = LocalDateTime.now().minusDays(daysAgo).minusMinutes(rnd.nextInt(600));
            String type = types[rnd.nextInt(types.length)];
            String area = areas[rnd.nextInt(areas.length)];
            String level = (type.contains("安全带") || type.contains("带电") || type.contains("动火") || type.contains("安全帽")) ? "MAJOR" : "SERIOUS";
            String status = statuses[rnd.nextInt(statuses.length)];
            String alertNo = "AL" + ts.format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmm")) + String.format("%03d", i);
            ViolationAlert a = ViolationAlert.builder().alertNo(alertNo)
                    .cameraId((long)(rnd.nextInt(10) + 1)).cameraName(area + " " + (rnd.nextInt(9)+1))
                    .area(area).violationType(type).alarmLevel(level)
                    .confidence(new BigDecimal(String.format("%.3f", 0.86 + rnd.nextDouble() * 0.12)))
                    .status("CLOSED".equals(status) ? "TRANSFERRED" : "CONFIRMED")
                    .confirmResult("REAL").detectedTime(ts).createdAt(ts).build();
            alertMapper.insert(a);
            String orderNo = "WO" + ts.format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmm")) + String.format("%03d", i);
            WorkOrder o = WorkOrder.builder().orderNo(orderNo).alertId(a.getId()).alertNo(alertNo)
                    .violationType(type).alarmLevel(level).priority("MAJOR".equals(level) ? "HIGH" : "MEDIUM")
                    .area(area).teamName("综合施工班").status(status).createdAt(ts).updatedAt(ts).build();
            orderMapper.insert(o);
            logMapper.insert(WorkOrderLog.builder().orderId(o.getId()).action("CREATE")
                    .operator("AI 引擎").remark("告警 " + alertNo + " 自动生成工单").createdAt(ts).build());
        }
    }
    private void initAdvice() {
        adviceMapper.insert(AiAdvice.builder().adviceType("RISK")
                .title("今日高风险作业风险研判")
                .content("吊装作业区与动火区存在交叉作业风险，建议加强旁站监护，核对电子围栏告警与人员持证情况。")
                .reason("汇总实时告警、违章趋势与《电力安全工作规程》研判")
                .model("DeepSeek + RAG").adoptStatus("PENDING").createdAt(LocalDateTime.now()).build());
    }
}
