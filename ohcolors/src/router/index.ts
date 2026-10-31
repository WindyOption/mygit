import { createRouter, createWebHistory } from 'vue-router';


import BasicLayout from '../components/Front.vue';
import Editorial from '../components/front/Editorial.vue';
import Album from '../components/front/Album.vue';
import Partner from '../components/front/Partner.vue';
import Team from '../components/front/Team.vue';
import About from '../components/front/About.vue';



import ManagerLayout from '../components/ManagerLayout.vue';
import aHome from '../components/manager/Home.vue';
import aEditorial from '../components/manager/Editorial.vue';
import aAbout from '../components/manager/About.vue';


import Noodles from '../components/NoodlesLayOut.vue';
import nHome from '../components/noodles/Home.vue';
import nAbout from '../components/noodles/About.vue';
import nArtists from '../components/noodles/Artists.vue';
import nAI from '../components/noodles/AI.vue';
import nVideo from '../components/noodles/Video.vue';
import nGroup from '../components/noodles/GroupImage.vue'



const routes = [
  {
    path: '/water',
    name: 'BasicLayout',
    component: BasicLayout,
    children: [
      {
        path: '',
        name: 'water',
        redirect: '/water/editorial',
      },
      {
        path: 'editorial',
        name: 'editorial',
        component: Editorial,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'commercial',
        name: 'album',
        component: Album,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'partner',
        name: 'partner',
        component: Partner,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'team',
        name: 'team',
        component: Team,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'aboutUs',
        name: 'about',
        component: About,
        meta: {
          keepAlive: false
        }
      },
    ]
  },
  {
    path: '/admin',
    name: 'ManagerLayout',
    component: ManagerLayout, // <-- 根路径使用 BasicLayout
    children: [
      {
        path: '',
        name: 'admin',
        redirect: '/admin/home',
      },
      {
        path: 'home',
        name: 'aHome',
        component: aHome,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'editorial',
        name: 'aEditorial',
        component: aEditorial,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'about',
        name: 'aAbout',
        component: aAbout,
        meta: {
          keepAlive: false
        }
      },
    ]
  },
  {
    path: '/',
    name: 'noodles',
    component: Noodles, 
    children: [
      {
        path: '',
        name: 'home',
        component: nHome,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'work/:name',
        name: 'group',
        component: nGroup,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'work',
        name: 'work',
        component: nArtists,
        meta: {
          keepAlive: true
        }
      },
      {
        path: 'ai',
        name: 'ai',
        component: nAI,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'video',
        name: 'video',
        component: nVideo,
        meta: {
          keepAlive: false
        }
      },
      {
        path: 'about',
        name: 'about',
        component: nAbout,
        meta: {
          keepAlive: false
        }
      },
     
    ]
  },
  // {
  //   path: '/:catchAll(.*)',
  //   name: 'NotFound',
  //   // component: () => import('../views/NotFoundView.vue') // 如果有 404 页面
  //   redirect: '/' // 或者重定向到首页/登录页
  // }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router;