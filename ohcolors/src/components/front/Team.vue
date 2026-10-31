<script setup lang="ts">
</script>




<template>
  <div class="container">

    <div class = "team-item">
      <img src="https://img1.baidu.com/it/u=2706234162,3061832697&fm=253&fmt=auto&app=138&f=JPEG?w=800&h=1191" >
      <div class="team-info">
        <span>noodles</span>
        <p class="item-detail">业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬,业界超级流弊的大佬</p>
      </div>
    </div>
    <!-- <el-divider /> -->

  </div>

</template>


<style scoped>
.container {
  display: flex;
  justify-content: center; /* 水平居中 */
  height: 60%;
  flex-wrap: wrap;
  /* 允许换行 */
  overflow-y: scroll;
  padding: 40px 8%;
}


.team-item{
  width:90vw;
  height: 100px;
  display: flex;
}
.team-item img{
  /* width: 100%; */
  height: 100%;
  aspect-ratio: 1 / 1; /* 宽高比为1:1 */
  object-fit: cover;
  border-radius: 100%;
}

.team-info p{
  text-align: left;
  text-indent:2em;
  font-size: 10px;
  margin: 0;
  overflow-y: hidden;
}
.item-detail{
  inherits: 2em;
}

@media (min-width: 1024px) {
  .team-item {
    height: 200px;
    width:60vw;
  }
  .team-item img{
    height: 100%;
    aspect-ratio: 1 / 1; /* 宽高比为1:1 */
    object-fit: cover;
    border-radius: 100%;
  }
  .team-info span{
    font-size: 1.2em;
    margin-left: 2vw;
    width:100%
  }
  .team-info p{
    text-indent:2em;
    font-size: 1.2em;
    margin-left: 2vw;
  }
}
</style>
