<script setup lang="ts">
</script>




<template>
<div class="main">

    <section class="about-us">
      <h2>我们的故事</h2>
      <p>
在数字影像的世界里，每一张照片都承载着一个故事，而修图则是赋予这些故事更深刻意义的艺术。[工作室名称] 成立于 [成立年份]，源于一群对影像艺术充满热情的专业修图师的共同梦想。我们相信，修图不仅是技术的展现，更是情感与创意的传递。
我们的旅程始于对完美的追求。在早期，我们专注于为少数客户提供高质量的修图服务，从广告摄影到婚纱照，从艺术创作到电商展示，我们用细致入微的工艺为每一张照片注入新的生命。随着时间的推移，我们的团队不断壮大，技术不断精进，但初心从未改变——用光影和色彩讲述每一个独特的故事。
我们的工作室坐落在 [城市名称]，这里不仅是创意的发源地，也是我们与客户深度交流的空间。我们深知，每一张照片背后都有客户对美的期待，因此我们始终坚持以客户为中心，倾听他们的需求，为他们量身定制最合适的修图方案。无论是大型广告项目，还是个人的珍贵回忆，我们都以同样的热情和专注对待。
      </p>

      <!-- <h2>我们的理念</h2>
<p>在 [工作室名称]，我们坚信修图是一种艺术，一种将技术与情感完美结合的艺术。我们的理念是“用细节雕琢完美，用色彩诠释情感”。我们深知，每一张照片都是独一无二的，因此我们拒绝千篇一律的修图模式，而是根据每张照片的特点和客户的需求，提供个性化的服务。
我们追求的不仅仅是技术上的精湛，更是情感上的共鸣。我们希望通过我们的努力，让每一张照片都能触动人心，成为客户珍贵记忆的一部分。无论是商业项目还是个人作品，我们都以最高的标准要求自己，确保每一张交付的照片都能让客户满意。
在 [工作室名称]，我们不仅仅是一个修图团队，更是一个充满创造力和热情的大家庭。我们相信，只有热爱我们所做的事情，才能真正为客户创造价值。我们期待与每一位客户合作，用我们的专业和热情，为他们的故事增添更多色彩。
</p> -->
    </section>

    <section class="services">
      <h2>我们的服务</h2>
      <div class="service-items">
        <div class="service-item">
          <h3>广告修图</h3>
          <p>为广告客户提供高质量的修图服务，确保图片在各种媒体上都能展现最佳效果。</p>
        </div>
        <div class="service-item">
          <h3>电商修图</h3>
          <p>针对电商平台的图片优化，提升商品的吸引力和销售转化率。</p>
        </div>
        <div class="service-item">
          <h3>婚纱摄影修图</h3>
          <p>为新人打造梦幻般的婚纱照，记录美好瞬间。</p>
        </div>
        <div class="service-item">
          <h3>艺术修图</h3>
          <p>结合艺术创意，为艺术家和设计师提供个性化的修图服务。</p>
        </div>
      </div>
    </section>

    <section class="contact-us">
      <h2>联系我们</h2>
      <div class = "contact-item">
      <p>
        如果您有任何问题或合作意向，请随时联系我们：
      </p>
      <ul>
        <li>微信：237818972389137</li>
        <li>小红书：237818972389137</li>
        <li>邮箱：contact@company.com</li>
        <li>电话：+86-123-456-7890</li>
        <li>地址：[公司地址]</li>
      </ul>
    </div>
    </section>
</div>

</template>


<style scoped>
.main{
  height: 100%;
  overflow-y: scroll;
}
section {
  /* padding: 2rem; */
  text-align: center;
  background-color: #fff;
  margin: 1rem 10%;
  width:80%;
}
section p{
  padding: 0 2em;
}
section h3{
  padding: 0 2em;
}
.service-items {
  display: flex;
  margin: 0 4px;
  justify-content: space-around;
  flex-wrap: wrap;
  /* background-color: #0ffff8; */
}
.service-item {
  width: 100%;
  /* margin-bottom: 1rem; */
  text-align: left;
}
@media (min-width: 1024px) {
  .service-item {
    width: calc(25% - 1rem);
    margin-bottom: 1rem;
  }
}
.about-us p{
  text-align: left;
  text-indent: 2em; /* 缩进两个字符宽度 */
  /* font-size: 1.2em; */
}

.contact-item{
  text-align: left;
}
.contact-us ul {
  list-style: none;
  padding: 0 2em;
}

.contact-us li {
  margin: 0.5rem 0;
}
</style>
