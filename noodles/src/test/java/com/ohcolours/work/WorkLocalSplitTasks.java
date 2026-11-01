package com.ohcolours.work;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/** Manual helper for the existing local fictional preview only. Make a SQLite backup first. */
public final class WorkLocalSplitTasks {
 @SuppressWarnings("unchecked") public static void main(String[] args)throws Exception{
  Path path=Path.of(args[0]).toAbsolutePath().normalize();
  if(!path.getParent().getFileName().toString().equals(".local-preview"))throw new IllegalArgumentException("Only .local-preview databases are allowed");
  String url="jdbc:sqlite:"+path;
  WorkApiService api=new WorkApiService(url,new WorkAuthService(url,false));var admin=api.memberById(1);
  int changed=0,skipped=0;
  for(var task:(List<Map<String,Object>>)api.read(admin,admin).get("tasks")){
   if(!WorkRules.isSharedTask(task))continue;
   try{api.write(admin,admin,Map.of("action","task.split","id",task.get("id"),"expected_version",task.get("split_version")));changed++;System.out.println("Split legacy task "+task.get("id"));}
   catch(WorkHttp invalid){skipped++;System.out.println("Needs quantity verification: task "+task.get("id"));}
  }
  System.out.println("Converted groups="+changed+", pending verification="+skipped);
 }
}
